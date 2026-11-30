import type { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/lib/db.server";
import { fromDbDate, toDbDate } from "@/lib/dates";
import { num } from "@/lib/num";
import type { Load, LoadStatus } from "@/lib/tms/data";

import type { Lookups } from "../../workspace/server/lookups";

export const loadInclude = {
  client: { select: { name: true } },
  driver: { select: { name: true } },
  truck: { select: { ref: true } },
  stops: { orderBy: { position: "asc" }, select: { location: true } },
  documents: { where: { kind: "RATE_CON" } },
} satisfies Prisma.LoadInclude;

type Row = Prisma.LoadGetPayload<{ include: typeof loadInclude }>;

const STATUS = { BOOKED: "Booked", IN_TRANSIT: "In transit", DELIVERED: "Delivered", INVOICED: "Invoiced" } as const;
const STATUS_DB = { Booked: "BOOKED", "In transit": "IN_TRANSIT", Delivered: "DELIVERED", Invoiced: "INVOICED" } as const;
const INVOICE = { NOT_INVOICED: "Not invoiced", SENT: "Sent", PAID: "Paid" } as const;
const INVOICE_DB = { "Not invoiced": "NOT_INVOICED", Sent: "SENT", Paid: "PAID" } as const;

const orUndef = (v: string | null) => (v === null || v === "" ? undefined : v);

export function loadToUi(l: Row): Load {
  const doc = l.documents[0];
  return {
    id: l.ref,
    loadNumber: orUndef(l.loadNumber),
    brokerLoadNumber: orUndef(l.brokerLoadNumber),
    brokerName: orUndef(l.brokerName),
    brokerMc: orUndef(l.brokerMc),
    rateCon: doc
      ? { name: doc.name, type: doc.mimeType, size: doc.sizeBytes, addedOn: fromDbDate(doc.addedOn), dataUrl: doc.dataUrl }
      : undefined,
    client: l.client?.name ?? "",
    origin: l.origin,
    destination: l.destination,
    miles: l.miles,
    pickup: fromDbDate(l.pickupDate),
    delivery: fromDbDate(l.deliveryDate),
    driver: l.driver?.name ?? "",
    rate: num(l.rate),
    fuelSurcharge: num(l.fuelSurcharge),
    status: STATUS[l.status] as LoadStatus,
    commodity: l.commodity,
    weightLbs: l.weightLbs,
    truckId: l.truck?.ref ?? "",
    invoiceStatus: INVOICE[l.invoiceStatus],
    invoiceDate: orUndef(fromDbDate(l.invoiceDate)),
    paidDate: orUndef(fromDbDate(l.paidDate)),
    invoiceNumber: orUndef(l.invoiceNumber),
    receiptNumber: orUndef(l.receiptNumber),
    stops: l.stops.map((s) => s.location),
    poNumber: l.poNumber,
    accessorials: num(l.accessorials),
    accessorialNote: l.accessorialNote,
    notes: l.notes,
    settlementWeek: orUndef(fromDbDate(l.settlementWeek)),
  };
}

const int = (v: unknown) => Math.round(Number(v) || 0);
const text = (v: string | undefined | null) => (v ?? "").trim();
const optText = (v: string | undefined | null) => text(v) || null;

/** Insert or update one load with its stops and rate confirmation, inside the caller's transaction. */
export async function upsertLoad(tx: Tx, organizationId: string, l: Load, lookups: Lookups) {
  // Sequential on purpose: a transaction uses a single connection.
  const clientId = await lookups.clientIdForName(l.client);
  const driverId = await lookups.employeeIdByName(l.driver);
  const truckId = await lookups.truckIdByRef(l.truckId);
  const data = {
    loadNumber: optText(l.loadNumber),
    brokerLoadNumber: optText(l.brokerLoadNumber),
    brokerName: optText(l.brokerName),
    brokerMc: optText(l.brokerMc),
    clientId,
    driverId,
    truckId,
    origin: text(l.origin),
    destination: text(l.destination),
    miles: int(l.miles),
    pickupDate: toDbDate(l.pickup),
    deliveryDate: toDbDate(l.delivery),
    rate: Number(l.rate) || 0,
    fuelSurcharge: Number(l.fuelSurcharge) || 0,
    accessorials: Number(l.accessorials) || 0,
    accessorialNote: text(l.accessorialNote),
    status: STATUS_DB[l.status] ?? "BOOKED",
    commodity: text(l.commodity),
    weightLbs: int(l.weightLbs),
    poNumber: text(l.poNumber),
    notes: l.notes ?? "",
    invoiceStatus: INVOICE_DB[l.invoiceStatus ?? "Not invoiced"] ?? "NOT_INVOICED",
    invoiceDate: toDbDate(l.invoiceDate),
    paidDate: toDbDate(l.paidDate),
    invoiceNumber: optText(l.invoiceNumber),
    receiptNumber: optText(l.receiptNumber),
    settlementWeek: toDbDate(l.settlementWeek),
  } satisfies Prisma.LoadUncheckedUpdateInput;

  const row = await tx.load.upsert({
    where: { organizationId_ref: { organizationId, ref: l.id } },
    create: { organizationId, ref: l.id, ...data },
    update: data,
    select: { id: true },
  });

  const stops = (l.stops ?? []).map((s) => s.trim()).filter(Boolean);
  await tx.loadStop.deleteMany({ where: { loadId: row.id } });
  if (stops.length) {
    await tx.loadStop.createMany({ data: stops.map((location, position) => ({ loadId: row.id, position, location })) });
  }

  if (l.rateCon?.dataUrl) {
    const doc = {
      name: l.rateCon.name || "rate-confirmation",
      mimeType: l.rateCon.type || "application/octet-stream",
      sizeBytes: int(l.rateCon.size),
      addedOn: toDbDate(l.rateCon.addedOn) ?? new Date(),
      dataUrl: l.rateCon.dataUrl,
    };
    await tx.loadDocument.upsert({
      where: { loadId_kind: { loadId: row.id, kind: "RATE_CON" } },
      create: { loadId: row.id, kind: "RATE_CON", ...doc },
      update: doc,
    });
  } else {
    await tx.loadDocument.deleteMany({ where: { loadId: row.id, kind: "RATE_CON" } });
  }
  return row.id;
}

/** Fields a driver may change on their own loads. Everything else is owner-only. */
export const DRIVER_EDITABLE_LOAD_FIELDS = [
  "status",
  "notes",
  "rateCon",
  "loadNumber",
  "brokerLoadNumber",
  "brokerName",
  "brokerMc",
  "poNumber",
] as const satisfies readonly (keyof Load)[];
