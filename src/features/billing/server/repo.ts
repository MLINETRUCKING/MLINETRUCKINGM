import { db } from "@/lib/db.server";

const iso = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
const money = (d: { toFixed: (n: number) => string } | null | undefined) => (d ? d.toFixed(2) : "0.00");

export const COMPANY_FIELDS = ["name", "address", "phone", "email", "mc", "dot", "ein", "paymentTerms", "remitNotes", "invoicePrefix"] as const;
export type CompanyInput = Partial<Record<(typeof COMPANY_FIELDS)[number], string | null>> & { nextInvoice?: number };

export async function company() {
  const c = await db().company.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
  return {
    name: c.name,
    address: c.address,
    phone: c.phone,
    email: c.email,
    mc: c.mc,
    dot: c.dot,
    ein: c.ein,
    paymentTerms: c.paymentTerms,
    remitNotes: c.remitNotes,
    invoicePrefix: c.invoicePrefix,
    nextInvoice: c.nextInvoice,
  };
}

export async function saveCompany(data: CompanyInput) {
  await db().company.upsert({ where: { id: 1 }, create: { id: 1, ...data, name: data.name || undefined, invoicePrefix: data.invoicePrefix ?? undefined }, update: { ...data, name: data.name || undefined, invoicePrefix: data.invoicePrefix ?? undefined } });
}

export async function invoice(loadId: string) {
  const l = await db().load.findUnique({ where: { id: loadId }, include: { broker: true, driver: { select: { name: true } }, truck: { select: { unit: true } } } });
  if (!l) return null;
  const lines = [
    { label: "Line haul", amount: money(l.rate) },
    ...(l.detention && !l.detention.isZero() ? [{ label: "Detention", amount: money(l.detention) }] : []),
    ...(l.extras && !l.extras.isZero() ? [{ label: "Accessorials (lumper, layover, TONU)", amount: money(l.extras) }] : []),
  ];
  const total = lines.reduce((a, x) => a + Number(x.amount), 0).toFixed(2);
  const missing = [
    !l.broker ? "broker" : null,
    !l.pickupCity && !l.pickupState ? "pickup city/state" : null,
    !l.deliveryCity && !l.deliveryState ? "delivery city/state" : null,
    !l.pickupDate ? "pickup date" : null,
  ].filter((x): x is string => x !== null);
  return {
    company: await company(),
    load: {
      id: l.id,
      loadNumber: l.loadNumber,
      poNumber: l.poNumber,
      invoiceNumber: l.invoiceNumber,
      invoicedOn: iso(l.invoicedOn),
      status: l.status,
      pickup: [l.pickupCity, l.pickupState].filter(Boolean).join(", ") || null,
      delivery: [l.deliveryCity, l.deliveryState].filter(Boolean).join(", ") || null,
      pickupDate: iso(l.pickupDate),
      deliveryDate: iso(l.deliveryDate),
      miles: l.loadedMiles,
      driver: l.driver?.name ?? null,
      truck: l.truck?.unit ?? null,
    },
    broker: l.broker ? { name: l.broker.name, mc: l.broker.mc, email: l.broker.email, phone: l.broker.phone, address: l.broker.billingAddress } : null,
    lines,
    total,
    missing,
  };
}

/** Give the load the next invoice number (once), and mark it invoiced. */
export async function issueInvoice(loadId: string) {
  return db().$transaction(async (tx) => {
    const l = await tx.load.findUniqueOrThrow({ where: { id: loadId }, select: { invoiceNumber: true, invoicedOn: true, status: true } });
    if (l.invoiceNumber) return l.invoiceNumber;
    const c = await tx.company.upsert({ where: { id: 1 }, create: { id: 1, nextInvoice: 1002 }, update: { nextInvoice: { increment: 1 } } });
    const number = `${c.invoicePrefix}${c.nextInvoice - 1}`;
    const today = new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z");
    await tx.load.update({
      where: { id: loadId },
      data: {
        invoiceNumber: number,
        invoicedOn: l.invoicedOn ?? today,
        status: ["BOOKED", "IN_TRANSIT", "DELIVERED"].includes(l.status) ? "INVOICED" : undefined,
      },
    });
    return number;
  });
}
