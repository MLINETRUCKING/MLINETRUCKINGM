import { useRef, useState } from "react";
import type { Load } from "@/lib/tms/data";
import { useTms } from "@/lib/tms/store";
import { errorsOf, validateInvoice, validateReceipt, warningsOf, type Issue } from "@/lib/tms/validate";

export function IssueList({ issues }: { issues: Issue[] }) {
  if (issues.length === 0) return null;
  return (
    <ul className="mt-1 space-y-0.5">
      {issues.map((i) => (
        <li
          key={`${i.level}-${i.field}-${i.message}`}
          className={`text-[12px] ${i.level === "error" ? "text-destructive" : "text-muted-foreground"}`}
        >
          {i.level === "error" ? "Required: " : "Check: "}
          {i.message}
        </li>
      ))}
    </ul>
  );
}

/**
 * Download button for a printable invoice or receipt. Runs field validation first
 * and refuses to open the document while required billing information is missing.
 */
export function DocDownload({
  load,
  kind,
  label,
}: {
  load: Load;
  kind: "invoice" | "receipt";
  label: string;
}) {
  const { state, settings, assignNumber } = useTms();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);

  function toggle() {
    const r = btnRef.current?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 4, left: Math.max(8, Math.min(r.left, window.innerWidth - 300)) });
    setOpen((v) => !v);
  }

  const client = state.clients.find((c) => c.name === load.client);
  const issues =
    kind === "invoice"
      ? validateInvoice(load, client, settings)
      : validateReceipt(load, client, settings);
  const errors = errorsOf(issues);
  const warnings = warningsOf(issues);

  async function generate() {
    setOpen(false);
    const url = `/print/${kind}/${load.id}?print=1`;
    const has = kind === "invoice" ? load.invoiceNumber : load.receiptNumber;
    if (has) {
      window.open(url, "_blank", "noreferrer");
      return;
    }
    // Open the tab right away (keeps pop-up blockers happy), then point it at the
    // document once the server has issued the number.
    const tab = window.open("about:blank", "_blank");
    try {
      await assignNumber(load.id, kind);
      if (tab) tab.location.href = url;
      else window.open(url, "_blank", "noreferrer");
    } catch {
      tab?.close();
    }
  }

  const blocked = errors.length > 0;

  return (
    <span className="relative inline-block">
      <button
        type="button"
        ref={btnRef}
        onClick={() => (blocked || warnings.length ? toggle() : generate())}
        className={`rounded-sm border px-2 py-0.5 text-[12px] hover:bg-muted ${
          blocked ? "border-destructive/60 text-destructive" : "border-input"
        }`}
      >
        {label}
        {blocked ? " ⚠" : warnings.length ? " •" : ""}
      </button>

      {open ? (
        <div
          style={{ top: pos.top, left: pos.left }}
          className="fixed z-50 w-72 rounded-sm border border-border bg-card p-3 text-left shadow-lg"
        >
          <p className="text-[12px] font-medium">
            {blocked ? "Missing required information" : "Before you print"}
          </p>
          <IssueList issues={[...errors, ...warnings]} />
          <div className="mt-2 flex gap-1.5">
            <button
              type="button"
              disabled={blocked}
              onClick={generate}
              className="rounded-sm bg-primary px-2 py-0.5 text-[12px] text-primary-foreground disabled:opacity-40"
            >
              {blocked ? "Fix first" : "Generate anyway"}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-sm border border-input px-2 py-0.5 text-[12px] hover:bg-muted"
            >
              Close
            </button>
          </div>
        </div>
      ) : null}
    </span>
  );
}
