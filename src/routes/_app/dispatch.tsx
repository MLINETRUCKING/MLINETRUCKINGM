import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { PageTitle } from "@/components/layout/AppShell";
import { boardFn } from "@/features/dispatch/dispatch.functions";

/** Today in the office's time zone (Eastern), as a UTC date. */
function officeToday() {
  return new Date(`${new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" })}T00:00:00Z`);
}
/** Monday of the week containing d. */
function monday(d: Date) {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return x.toISOString().slice(0, 10);
}
const shift = (w: string, days: number) => new Date(Date.parse(`${w}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

const boardQuery = (weekStart: string) =>
  queryOptions({ queryKey: ["dispatch", weekStart], queryFn: () => boardFn({ data: { weekStart } }), staleTime: 30_000 });

export const Route = createFileRoute("/_app/dispatch")({
  validateSearch: z.object({ week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
  loaderDeps: ({ search }) => ({ week: search.week ? monday(new Date(`${search.week}T00:00:00Z`)) : monday(officeToday()) }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(boardQuery(deps.week)),
  component: Dispatch,
});

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TONE: Record<string, string> = {
  BOOKED: "bg-highlight/70 text-foreground",
  IN_TRANSIT: "bg-foreground text-background",
  DELIVERED: "bg-primary/25 text-foreground",
  INVOICED: "bg-secondary text-foreground",
  PAID: "bg-secondary text-muted-foreground",
};
const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

function Dispatch() {
  const { week } = Route.useLoaderDeps();
  const { data } = useSuspenseQuery(boardQuery(week));
  const today = officeToday().toISOString().slice(0, 10);
  const open = data.rows.reduce((a, r) => a + (7 - r.loadedDays), 0);
  return (
    <>
      <PageTitle title="Dispatch" note={`Week of ${data.days[0]} · ${open} open driver-days`} />
      <div className="mb-3 flex flex-wrap items-center gap-2 text-[13px]">
        <Link to="/dispatch" search={{ week: shift(week, -7) }} className="rounded-[10px] bg-card px-3 py-1.5" aria-label="Previous week">
          ←
        </Link>
        <Link to="/dispatch" search={{}} className="rounded-[10px] bg-card px-3 py-1.5">
          This week
        </Link>
        <Link to="/dispatch" search={{ week: shift(week, 7) }} className="rounded-[10px] bg-card px-3 py-1.5" aria-label="Next week">
          →
        </Link>
        <span className="ml-auto flex flex-wrap items-center gap-3 text-[12px] text-muted-foreground">
          <span className="flex items-center gap-1"><i className="size-2.5 rounded-full bg-highlight" /> Booked</span>
          <span className="flex items-center gap-1"><i className="size-2.5 rounded-full bg-foreground" /> In transit</span>
          <span className="flex items-center gap-1"><i className="size-2.5 rounded-full bg-primary/25" /> Delivered</span>
          <span className="flex items-center gap-1"><i className="size-2.5 rounded-full border border-dashed border-border" /> Open (no load)</span>
        </span>
      </div>
      <div className="overflow-x-auto rounded-[16px] bg-card p-2">
        <table className="w-full min-w-[900px] table-fixed text-[12px]">
          <thead>
            <tr>
              <th className="label w-[170px] px-3 py-2 text-left font-normal">Driver</th>
              {data.days.map((d, i) => (
                <th key={d} className={`label px-1 py-2 text-left font-normal ${d === today ? "text-foreground" : ""}`}>
                  {DOW[i]} {d.slice(5).replace("-", "/")}
                </th>
              ))}
              <th className="label w-[90px] px-3 py-2 text-right font-normal">Week</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-muted-foreground">
                  No active drivers.
                </td>
              </tr>
            ) : (
              data.rows.map((r) => (
                <tr key={r.id} className="border-t border-border/70 align-top">
                  <td className="px-3 py-2">
                    <div className="truncate text-[13px]">{r.name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {r.truck ? `Truck ${r.truck}` : "No truck"} · {r.loadedDays}/7 loaded
                    </div>
                  </td>
                  {data.days.map((d) => {
                    const on = r.loads.filter((l) => l.from <= d && l.to >= d);
                    return (
                      <td key={d} className={`px-1 py-1.5 ${d === today ? "bg-accent/40" : ""}`}>
                        {on.length === 0 ? (
                          <div className="h-full min-h-9 rounded-[8px] border border-dashed border-border/80" />
                        ) : (
                          <div className="space-y-1">
                            {on.map((l) => (
                              <Link
                                key={l.id}
                                to="/loads"
                                search={{ tab: "load" }}
                                title={`${l.loadNumber} · ${l.route} · ${l.broker ?? ""} · $${l.rate}`}
                                className={`block truncate rounded-[8px] px-2 py-1 ${TONE[l.status] ?? "bg-secondary"}`}
                              >
                                {l.from === d || d === data.days[0] ? (
                                  <>
                                    <span className="font-medium">#{l.loadNumber}</span> {l.route}
                                  </>
                                ) : (
                                  <span className="opacity-70">→ {l.to === d ? "delivers" : "en route"}</span>
                                )}
                              </Link>
                            ))}
                          </div>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 text-right tabular-nums">{r.revenue ? usd(r.revenue) : "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[12px] text-muted-foreground">
        A load shows from its pickup date to its delivery date. Dashed days have no load: the driver is open or home.
      </p>
    </>
  );
}
