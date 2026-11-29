import { useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PageHeading, SiteFooter, SiteHeader } from "@/components/tms/Chrome";
import {
  CSV_TEMPLATES,
  coerceRow,
  downloadFile,
  parseCsv,
  templateCsv,
  toCsv,
} from "@/lib/tms/csv";
import { useTms, type TmsState } from "@/lib/tms/store";

export const Route = createFileRoute("/_authenticated/backup")({
  head: () => ({
    meta: [
      { title: "Backup & restore | M-LINE LINK OPERATION Operations Console" },
      {
        name: "description",
        content:
          "Export clients, employees, loads, invoices, trucks, and expenses to CSV, then restore them from file to move or back up browser-stored dispatch records.",
      },
      { property: "og:title", content: "Backup & restore | M-LINE LINK OPERATION Operations Console" },
      {
        property: "og:description",
        content: "CSV export and restore for all locally stored dispatch and billing records.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Backup,
});

type Key = Exclude<keyof TmsState, "settings">;

const DATASETS: { key: Key; label: string; note: string; numeric: string[] }[] = [
  {
    key: "loads",
    label: "Loads & invoices",
    note: "Lane, mileage, rate, assignment, status, invoice status and dates",
    numeric: ["miles", "rate", "weightLbs"],
  },
  { key: "clients", label: "Clients", note: "Billing contacts, terms, balances", numeric: ["openBalance"] },
  { key: "employees", label: "Employees", note: "Drivers and admin, pay type and rate", numeric: ["payRate"] },
  {
    key: "trucks",
    label: "Trucks",
    note: "Units, VIN, plate, odometer, PM interval",
    numeric: ["year", "odometer", "lastServiceMiles", "serviceIntervalMiles"],
  },
  {
    key: "expenses",
    label: "Expenses",
    note: "Fuel, tolls, repairs, insurance, permits",
    numeric: ["gallons", "amount"],
  },
  {
    key: "maintenance",
    label: "Maintenance",
    note: "Service history by unit",
    numeric: ["odometer", "cost"],
  },
  { key: "ifta", label: "IFTA entries", note: "Quarterly miles and tax-paid gallons", numeric: ["miles", "taxPaidGallons"] },
];

const stamp = () => new Date().toISOString().slice(0, 10);

function Backup() {
  const { state, replace } = useTms();
  const [msg, setMsg] = useState<string>("");
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  function exportOne(key: Key, label: string) {
    const rows = state[key] as unknown as Record<string, unknown>[];
    if (rows.length === 0) {
      setMsg(`${label}: nothing to export.`);
      return;
    }
    downloadFile(`mline-${key}-${stamp()}.csv`, toCsv(rows));
    setMsg(`Exported ${rows.length} ${label.toLowerCase()} rows.`);
  }

  function exportAll() {
    const bundle = JSON.stringify(state, null, 2);
    downloadFile(`mline-full-backup-${stamp()}.json`, bundle, "application/json");
    for (const d of DATASETS) {
      const rows = state[d.key] as unknown as Record<string, unknown>[];
      if (rows.length) downloadFile(`mline-${d.key}-${stamp()}.csv`, toCsv(rows));
    }
    setMsg("Exported a full JSON backup plus one CSV per dataset.");
  }

  async function restoreOne(key: Key, label: string, numeric: string[], file: File) {
    try {
      const text = await file.text();
      const parsed = parseCsv(text).map((r) => coerceRow(r, numeric));
      const rows = parsed.filter((r) => typeof r.id === "string" && r.id !== "");
      if (rows.length === 0) {
        setMsg(`${label}: no rows with an id column found — file not applied.`);
        return;
      }
      replace(key, rows as unknown as TmsState[typeof key]);
      setMsg(`Restored ${rows.length} ${label.toLowerCase()} rows from ${file.name}.`);
    } catch {
      setMsg(`${label}: could not read that file.`);
    }
  }

  async function restoreJson(file: File) {
    try {
      const parsed = JSON.parse(await file.text()) as Partial<TmsState>;
      let n = 0;
      for (const d of DATASETS) {
        const rows = parsed[d.key];
        if (Array.isArray(rows)) {
          replace(d.key, rows as TmsState[typeof d.key]);
          n += rows.length;
        }
      }
      setMsg(n ? `Restored ${n} records from the full backup file.` : "No records found in that file.");
    } catch {
      setMsg("That JSON backup could not be parsed.");
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <PageHeading
          title="Backup & restore"
          note="Records live in this browser only. Export CSV or a full JSON backup, and restore from file after clearing data or moving to another machine."
          action={
            <button
              type="button"
              onClick={exportAll}
              className="rounded-sm bg-primary px-3 py-1.5 text-[13px] font-medium text-primary-foreground"
            >
              Export everything
            </button>
          }
        />

        {msg ? (
          <p className="panel mt-4 px-3 py-2 text-[13px] text-muted-foreground">{msg}</p>
        ) : null}

        <div className="panel mt-4 overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-border bg-subtle text-left">
                <th className="px-3 py-2 font-medium">Dataset</th>
                <th className="px-3 py-2 text-right font-medium">Rows</th>
                <th className="px-3 py-2 font-medium">Contents</th>
                <th className="px-3 py-2 font-medium">Backup</th>
              </tr>
            </thead>
            <tbody>
              {DATASETS.map((d) => (
                <tr key={d.key} className="border-b border-border last:border-0">
                  <td className="px-3 py-2 font-medium">{d.label}</td>
                  <td className="num px-3 py-2 text-right">{state[d.key].length}</td>
                  <td className="px-3 py-2 text-muted-foreground">{d.note}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => exportOne(d.key, d.label)}
                        className="rounded-sm border border-input px-2 py-0.5 text-[12px] hover:bg-muted"
                      >
                        Export CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => inputs.current[d.key]?.click()}
                        className="rounded-sm border border-input px-2 py-0.5 text-[12px] hover:bg-muted"
                      >
                        Restore CSV
                      </button>
                      <input
                        ref={(el) => {
                          inputs.current[d.key] = el;
                        }}
                        type="file"
                        accept=".csv,text/csv"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void restoreOne(d.key, d.label, d.numeric, f);
                          e.target.value = "";
                        }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section className="panel mt-4 px-4 py-3">
          <h2 className="text-[14px] font-semibold">Import templates</h2>
          <p className="mt-1 text-[12px] text-muted-foreground">
            Download a blank CSV with the exact columns this app expects, fill it in with your real
            records in a spreadsheet, then use “Restore CSV” above to load it. Each template ships
            with one example row — delete it before importing.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {CSV_TEMPLATES.map((t) => (
              <div key={t.key} className="rounded-sm border border-border px-3 py-2">
                <p className="text-[13px] font-medium">{t.label}</p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">{t.note}</p>
                <button
                  type="button"
                  onClick={() => {
                    downloadFile(t.file, templateCsv(t));
                    setMsg(`Downloaded ${t.file}.`);
                  }}
                  className="mt-2 rounded-sm border border-input px-2 py-0.5 text-[12px] hover:bg-muted"
                >
                  Download template
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="panel mt-4 px-4 py-3">
          <h2 className="text-[14px] font-semibold">Full backup file</h2>
          <p className="mt-1 text-[12px] text-muted-foreground">
            The JSON backup holds every dataset in one file and restores them all at once. A CSV
            restore replaces that single dataset — rows must keep their original column headers and
            an <span className="num">id</span> value.
          </p>
          <label className="mt-3 inline-block cursor-pointer rounded-sm border border-input px-2.5 py-1 text-[12px] hover:bg-muted">
            Restore full JSON backup
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void restoreJson(f);
                e.target.value = "";
              }}
            />
          </label>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
