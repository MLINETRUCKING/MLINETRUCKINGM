/** Tiny CSV helpers for browser-local backup / restore. */

export function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  const esc = (v: unknown) => {
    const s = v === undefined || v === null ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\r\n");
}

/** Parse a CSV string into row objects, honouring quoted fields. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") field += ch;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }

  const [header, ...body] = rows.filter((r) => r.some((c) => c.trim() !== ""));
  if (!header) return [];
  return body.map((r) => {
    const obj: Record<string, string> = {};
    header.forEach((h, i) => {
      obj[h.trim()] = (r[i] ?? "").trim();
    });
    return obj;
  });
}

/** Coerce CSV strings back to numbers where the seed shape expects numbers. */
export function coerceRow(
  row: Record<string, string>,
  numericKeys: string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...row };
  for (const k of numericKeys) {
    if (k in out) {
      const n = Number(out[k]);
      out[k] = Number.isFinite(n) ? n : 0;
    }
  }
  return out;
}

export function downloadFile(name: string, contents: string, mime = "text/csv;charset=utf-8") {
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface CsvTemplate {
  key: string;
  label: string;
  file: string;
  note: string;
  columns: string[];
  sample: (string | number)[];
}

/** Header + one example row so a spreadsheet import matches the app's shape. */
export const CSV_TEMPLATES: CsvTemplate[] = [
  {
    key: "clients",
    label: "Clients",
    file: "template-clients.csv",
    note: "One row per billing customer. openBalance is a number, no currency symbol.",
    columns: ["id", "name", "contact", "phone", "email", "address", "terms", "openBalance"],
    sample: [
      "C-101",
      "Example Shipper Inc.",
      "Jane Doe",
      "(614) 555-0100",
      "ap@example.com",
      "100 Main St, Columbus, OH 43215",
      "Net 30",
      0,
    ],
  },
  {
    key: "trucks",
    label: "Trucks",
    file: "template-trucks.csv",
    note: "status must be Active, In shop, or Out of service.",
    columns: [
      "id",
      "unit",
      "year",
      "make",
      "model",
      "vin",
      "plate",
      "odometer",
      "lastServiceMiles",
      "serviceIntervalMiles",
      "status",
    ],
    sample: [
      "T-101",
      "101",
      2021,
      "Freightliner",
      "Cascadia",
      "1FUJHHDR0MLL00000",
      "OH ABC-1234",
      250000,
      240000,
      25000,
      "Active",
    ],
  },
  {
    key: "employees",
    label: "Drivers & staff",
    file: "template-drivers.csv",
    note: "payType must be Per mile, Percentage, or Hourly. payRate 0.62 = $/mi, 0.30 = 30%.",
    columns: ["id", "name", "role", "cdl", "phone", "payType", "payRate", "hiredOn", "status"],
    sample: [
      "E-01",
      "Driver Name",
      "Company Driver",
      "OH A-0000000",
      "(614) 555-0101",
      "Per mile",
      0.62,
      "2026-01-15",
      "Active",
    ],
  },
  {
    key: "loads",
    label: "Loads",
    file: "template-loads.csv",
    note: "Dates use YYYY-MM-DD. status: Booked, In transit, Delivered, Invoiced.",
    columns: [
      "id",
      "client",
      "origin",
      "destination",
      "miles",
      "pickup",
      "delivery",
      "driver",
      "truckId",
      "rate",
      "status",
      "commodity",
      "weightLbs",
    ],
    sample: [
      "L-1001",
      "Example Shipper Inc.",
      "Columbus, OH",
      "Chicago, IL",
      355,
      "2026-09-01",
      "2026-09-02",
      "Driver Name",
      "T-101",
      1200,
      "Booked",
      "Palletized freight",
      28000,
    ],
  },
  {
    key: "invoices",
    label: "Invoices",
    file: "template-invoices.csv",
    note: "Invoices attach to an existing load id. invoiceStatus: Not invoiced, Sent, Paid.",
    columns: [
      "id",
      "client",
      "rate",
      "invoiceNumber",
      "invoiceStatus",
      "invoiceDate",
      "paidDate",
      "status",
    ],
    sample: [
      "L-1001",
      "Example Shipper Inc.",
      1200,
      "INV-1001",
      "Sent",
      "2026-09-02",
      "",
      "Invoiced",
    ],
  },
];

export function templateCsv(t: CsvTemplate) {
  const row: Record<string, unknown> = {};
  t.columns.forEach((c, i) => {
    row[c] = t.sample[i] ?? "";
  });
  return toCsv([row]);
}
