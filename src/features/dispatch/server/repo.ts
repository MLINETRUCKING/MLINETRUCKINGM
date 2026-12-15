import { db } from "@/lib/db.server";

const DAY = 86_400_000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Week board: every active driver and the loads they have on each day of the week. */
export async function board(weekStart: string) {
  const start = new Date(`${weekStart}T00:00:00Z`);
  const end = new Date(start.getTime() + 6 * DAY);
  const [drivers, loads] = await Promise.all([
    db().driver.findMany({
      where: { active: true, stage: { notIn: ["TERMINATED", "APPLICANT"] } },
      select: { id: true, name: true, type: true, truck: { select: { unit: true } } },
      orderBy: { name: "asc" },
    }),
    // A load is on the board from pickup to delivery (pickup day only if no delivery date).
    db().load.findMany({
      where: {
        driverId: { not: null },
        status: { not: "CANCELLED" },
        pickupDate: { lte: end, gte: new Date(start.getTime() - 14 * DAY) },
        OR: [{ deliveryDate: { gte: start } }, { deliveryDate: null, pickupDate: { gte: start } }],
      },
      select: {
        id: true,
        loadNumber: true,
        driverId: true,
        pickupDate: true,
        deliveryDate: true,
        pickupCity: true,
        pickupState: true,
        deliveryCity: true,
        deliveryState: true,
        lane: true,
        status: true,
        rate: true,
        broker: { select: { name: true } },
      },
      orderBy: { pickupDate: "asc" },
    }),
  ]);
  const days = Array.from({ length: 7 }, (_, i) => iso(new Date(start.getTime() + i * DAY)));
  const place = (c: string | null, s: string | null) => [c, s].filter(Boolean).join(", ");
  return {
    days,
    rows: drivers.map((d) => {
      const mine = loads
        .filter((l) => l.driverId === d.id)
        .map((l) => ({
          id: l.id,
          loadNumber: l.loadNumber,
          from: iso(l.pickupDate!),
          to: iso(l.deliveryDate ?? l.pickupDate!),
          route: l.pickupCity || l.deliveryCity ? `${place(l.pickupCity, l.pickupState)} → ${place(l.deliveryCity, l.deliveryState)}` : (l.lane ?? ""),
          status: l.status,
          broker: l.broker?.name ?? null,
          rate: l.rate.toFixed(2),
        }));
      const loadedDays = days.filter((day) => mine.some((l) => l.from <= day && l.to >= day)).length;
      // Pay counts in the week the load picks up, so a load across two weeks is not counted twice.
      const revenue = mine.filter((l) => l.from >= days[0]!).reduce((a, l) => a + Number(l.rate), 0);
      return { id: d.id, name: d.name, type: d.type, truck: d.truck?.unit ?? null, loads: mine, loadedDays, revenue };
    }),
  };
}
