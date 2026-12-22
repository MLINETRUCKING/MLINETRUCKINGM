import { db } from "@/lib/db.server";

import { billingChanged, paymentStatus } from "../status";

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** Every delivered, invoiced or paid load with what billing needs to see. */
export async function billingLoads() {
  const rows = await db().load.findMany({
    where: { status: { in: ["DELIVERED", "INVOICED", "PAID"] } },
    orderBy: [{ deliveryDate: { sort: "desc", nulls: "last" } }, { pickupDate: { sort: "desc", nulls: "last" } }],
    select: {
      id: true, loadNumber: true, brokerLoadNumber: true, status: true,
      pickupDate: true, deliveryDate: true, invoicedOn: true, fundedOn: true, paidOn: true,
      rate: true, detention: true, extras: true, amountPaid: true, billingNote: true,
      broker: { select: { name: true } }, driver: { select: { name: true } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    loadNumber: r.loadNumber,
    brokerLoadNumber: r.brokerLoadNumber,
    status: r.status as string,
    broker: r.broker?.name ?? null,
    driver: r.driver?.name ?? null,
    date: iso(r.deliveryDate ?? r.pickupDate),
    invoicedOn: iso(r.invoicedOn),
    fundedOn: iso(r.fundedOn),
    paidOn: iso(r.paidOn),
    amountPaid: num(r.amountPaid),
    notes: r.billingNote,
    total: Number(r.rate) + (num(r.detention) ?? 0) + (num(r.extras) ?? 0),
  }));
}

export type PaymentInput = { id: string; invoicedOn: string | null; fundedOn: string | null; paidOn: string | null; amountPaid: number | null; notes?: string | null };

/** Record billing dates and the amount paid; moves the load's status along with them. */
export async function savePayment(p: PaymentInput) {
  const d = (s: string | null) => (s ? new Date(`${s}T00:00:00Z`) : null);
  const cur = await db().load.findUniqueOrThrow({ where: { id: p.id }, select: { status: true, invoicedOn: true, fundedOn: true, paidOn: true, amountPaid: true } });
  if (p.notes !== undefined) await db().load.update({ where: { id: p.id }, data: { billingNote: p.notes } });
  if (!billingChanged(cur, { ...p, invoicedOn: d(p.invoicedOn), fundedOn: d(p.fundedOn), paidOn: d(p.paidOn) })) return;
  const status = paymentStatus(cur.status, cur.paidOn !== null || cur.amountPaid !== null, p) as typeof cur.status;
  await db().load.update({
    where: { id: p.id },
    data: { invoicedOn: d(p.invoicedOn), fundedOn: d(p.fundedOn), paidOn: d(p.paidOn), amountPaid: p.amountPaid, status },
  });
}
