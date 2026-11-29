import { useEffect, useRef, useState } from "react";
import { money, type Load, type LoadStatus } from "@/lib/tms/data";

const STAGES: { status: LoadStatus; label: string; color: string; bg: string }[] = [
  { status: "Booked", label: "Booked", color: "#1d4e85", bg: "#eaf2fb" },
  { status: "In transit", label: "In transit", color: "#8a5a00", bg: "#fdf3e2" },
  { status: "Delivered", label: "Delivered", color: "#1e7a46", bg: "#e9f6ef" },
  { status: "Invoiced", label: "Invoiced", color: "#5b4b8a", bg: "#f0edf9" },
];

/**
 * Live status pipeline. Counts update the moment a load is booked, assigned or
 * completed on any device, because the store is subscribed to record changes.
 */
export function StatusPipeline({ loads }: { loads: Load[] }) {
  const signature = loads.map((l) => `${l.id}:${l.status}:${l.driver}`).join("|");
  const first = useRef(true);
  const [pulse, setPulse] = useState(false);
  const [changedAt, setChangedAt] = useState<string>("");

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setPulse(true);
    setChangedAt(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
    const t = setTimeout(() => setPulse(false), 1600);
    return () => clearTimeout(t);
  }, [signature]);

  return (
    <section className="panel mt-4 px-3 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="label">Status pipeline</p>
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
            pulse
              ? "border-[#2f8f5b] bg-[#e9f6ef] text-success"
              : "border-border bg-subtle text-muted-foreground"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${pulse ? "bg-success" : "bg-[#9aa3ae]"}`}
            aria-hidden
          />
          {pulse ? "Updating live" : "Live"}
        </span>
        {changedAt ? (
          <span className="text-[11px] text-muted-foreground">Last change {changedAt}</span>
        ) : null}
      </div>

      <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {STAGES.map((s) => {
          const rows = loads.filter((l) => l.status === s.status);
          const value = rows.reduce((sum, l) => sum + (l.rate || 0), 0);
          const unassigned = rows.filter((l) => !l.driver).length;
          return (
            <div
              key={s.status}
              className="rounded-sm border px-3 py-2"
              style={{ borderColor: s.color, background: s.bg }}
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: s.color }}>
                {s.label}
              </p>
              <p className="num text-[20px] font-bold leading-tight" style={{ color: s.color }}>
                {rows.length}
              </p>
              <p className="num text-[11px] text-muted-foreground">{money(value)}</p>
              {unassigned ? (
                <p className="text-[11px] text-destructive">{unassigned} unassigned</p>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
