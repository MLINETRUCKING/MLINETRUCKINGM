import { useEffect, type ReactNode } from "react";
import { useTms } from "@/lib/tms/store";

/** Link that opens a print document and immediately triggers the PDF dialog. */
export function DownloadDocLink({
  href,
  children,
  className = "",
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <a
      href={`${href}${href.includes("?") ? "&" : "?"}print=1`}
      target="_blank"
      rel="noreferrer"
      className={
        className ||
        "inline-block rounded-sm border border-input px-2 py-0.5 text-[12px] hover:bg-muted"
      }
    >
      {children}
    </a>
  );
}

export function PrintToolbar({ backTo, backLabel }: { backTo: string; backLabel: string }) {
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("print") !== "1") return;
    const t = setTimeout(() => window.print(), 500);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="no-print border-b border-border bg-card">
      <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-3">
        <a
          href={backTo}
          className="rounded-sm border border-input px-2.5 py-1.5 text-[13px] hover:bg-muted"
        >
          ← {backLabel}
        </a>
        <button
          type="button"
          onClick={() => window.print()}
          className="ml-auto rounded-sm bg-primary px-3 py-1.5 text-[13px] text-primary-foreground"
        >
          Print / Save as PDF
        </button>
      </div>
    </div>
  );
}

export function PrintSheet({
  docTitle,
  docMeta,
  children,
}: {
  docTitle: string;
  docMeta: { label: string; value: string }[];
  children: ReactNode;
}) {
  const { settings } = useTms();
  const BUSINESS = settings.company;
  return (
    <div className="print-sheet mx-auto my-6 max-w-3xl border border-border bg-card px-10 py-9 text-[13px] text-foreground">
      <header className="flex items-start justify-between gap-8 border-b border-foreground/70 pb-3">
        <div>
          <h1 className="text-[17px] font-semibold">{BUSINESS.name}</h1>
          {BUSINESS.address ? <p className="text-[12px]">{BUSINESS.address}</p> : null}
          {BUSINESS.phone || BUSINESS.email ? (
            <p className="text-[12px]">
              {[BUSINESS.phone, BUSINESS.email].filter(Boolean).join(" · ")}
            </p>
          ) : null}
          {BUSINESS.dot || BUSINESS.mc ? (
            <p className="text-[12px]">
              {[BUSINESS.dot, BUSINESS.mc].filter(Boolean).join(" · ")}
            </p>
          ) : null}
        </div>
        <div className="text-right">
          <p className="text-[15px] font-semibold uppercase tracking-wide">{docTitle}</p>
          <table className="mt-1 ml-auto text-[12px]">
            <tbody>
              {docMeta.map((m) => (
                <tr key={m.label}>
                  <td className="pr-3 text-left align-top">{m.label}</td>
                  <td className="num text-right align-top">{m.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </header>

      {children}

      <footer className="mt-10 border-t border-border pt-3 text-[11px]">
        <p>
          {BUSINESS.name} — Based in Columbus, OH — Serving the Midwest (400–700 mile radius)
        </p>
        {BUSINESS.address || BUSINESS.ein ? (
          <p>
            {[BUSINESS.address && `Remit to ${BUSINESS.address}`, BUSINESS.ein && `EIN ${BUSINESS.ein}`]
              .filter(Boolean)
              .join(" · ")}
          </p>
        ) : null}
      </footer>
    </div>
  );
}

export const thStyle =
  "border-b border-foreground/60 px-2 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wide";
export const tdStyle = "border-b border-border px-2 py-1.5 align-top";
