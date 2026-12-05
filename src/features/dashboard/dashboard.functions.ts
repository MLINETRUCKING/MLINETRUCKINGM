import { createServerFn } from "@tanstack/react-start";

import { requireUser } from "@/features/auth/access.middleware";
import { summary } from "@/features/compliance/server/repo";
import { db } from "@/lib/db.server";

const n = (v: { toNumber(): number } | null | undefined) => (v ? v.toNumber() : 0);

/** Everything the home screen needs in one round trip. Drivers get only their own numbers. */
export const dashboardFn = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const user = context.user;
    const own = user.role === "DRIVER";
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
    const loadWhere = own ? { driver: { userId: user.id } } : {};
    const [compliance, monthLoads, active, open, drafts, recent] = await Promise.all([
      summary(user),
      db().load.findMany({
        where: { ...loadWhere, status: { not: "CANCELLED" }, OR: [{ deliveryDate: { gte: monthStart } }, { deliveryDate: null, pickupDate: { gte: monthStart } }] },
        select: { rate: true, detention: true, extras: true, loadedMiles: true, deadheadMiles: true },
      }),
      db().load.count({ where: { ...loadWhere, status: { in: ["BOOKED", "IN_TRANSIT"] } } }),
      own ? [] : db().load.findMany({ where: { status: { in: ["DELIVERED", "INVOICED"] } }, select: { rate: true, detention: true, extras: true, invoicedOn: true, deliveryDate: true, pickupDate: true } }),
      own ? 0 : db().settlement.count({ where: { status: { in: ["DRAFT", "APPROVED"] } } }),
      db().load.findMany({
        where: loadWhere,
        orderBy: [{ pickupDate: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
        take: 6,
        select: { id: true, loadNumber: true, lane: true, status: true, rate: true, driver: { select: { name: true } }, broker: { select: { name: true } } },
      }),
    ]);
    const revenue = monthLoads.reduce((a, l) => a + n(l.rate) + n(l.detention) + n(l.extras), 0);
    const loaded = monthLoads.reduce((a, l) => a + (l.loadedMiles ?? 0), 0);
    const empty = monthLoads.reduce((a, l) => a + (l.deadheadMiles ?? 0), 0);
    const day = 86_400_000;
    const owed = open.reduce((a, l) => a + n(l.rate) + n(l.detention) + n(l.extras), 0);
    const overdue = open
      .filter((l) => {
        const since = l.invoicedOn ?? l.deliveryDate ?? l.pickupDate;
        return since && Date.now() - since.getTime() > 30 * day;
      })
      .reduce((a, l) => a + n(l.rate) + n(l.detention) + n(l.extras), 0);
    return {
      compliance,
      month: { revenue, loads: monthLoads.length, ratePerMile: loaded + empty ? revenue / (loaded + empty) : null, deadheadPct: loaded + empty ? Math.round((empty / (loaded + empty)) * 100) : null },
      activeLoads: active,
      receivables: own ? null : { owed, overdue },
      settlementsOpen: drafts,
      recent: recent.map((l) => ({ id: l.id, loadNumber: l.loadNumber, lane: l.lane, status: l.status, rate: n(l.rate), driver: l.driver?.name ?? null, broker: l.broker?.name ?? null })),
    };
  });
