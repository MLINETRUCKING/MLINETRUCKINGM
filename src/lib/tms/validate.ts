import type { Client, Load } from "./data";
import type { TmsSettings } from "./settings";

export interface Issue {
  field: string;
  message: string;
  level: "error" | "warning";
}

function req(value: string | number | undefined, field: string, message: string): Issue[] {
  const empty =
    value === undefined || value === null || String(value).trim() === "" || value === 0;
  return empty ? [{ field, message, level: "error" }] : [];
}

export function validateCompany(s: TmsSettings): Issue[] {
  const c = s.company;
  return [
    ...req(c.name, "company.name", "Company name is required on printed documents."),
    ...req(c.address, "company.address", "Remit-to address is missing."),
    ...(c.phone || c.email
      ? []
      : [
          {
            field: "company.contact",
            message: "Add a phone number or email so clients can reach you.",
            level: "warning" as const,
          },
        ]),
    ...(c.mc || c.dot
      ? []
      : [
          {
            field: "company.authority",
            message: "MC / USDOT numbers are blank.",
            level: "warning" as const,
          },
        ]),
  ];
}

export function validateClient(client: Client | undefined, name: string): Issue[] {
  if (!client)
    return [
      {
        field: "client",
        message: `No client record found for "${name || "—"}". Add it under Clients so billing details print.`,
        level: "error",
      },
    ];
  return [
    ...req(client.address, "client.address", "Client billing address is missing."),
    ...(client.email
      ? []
      : [{ field: "client.email", message: "Client AP email is blank.", level: "warning" as const }]),
    ...(client.contact
      ? []
      : [
          {
            field: "client.contact",
            message: "Client contact name is blank.",
            level: "warning" as const,
          },
        ]),
    ...(client.terms
      ? []
      : [{ field: "client.terms", message: "Payment terms not set.", level: "warning" as const }]),
  ];
}

export function validateLoad(load: Load): Issue[] {
  return [
    ...req(load.client, "load.client", "Load has no client."),
    ...req(load.origin, "load.origin", "Pickup location is missing."),
    ...req(load.destination, "load.destination", "Delivery location is missing."),
    ...req(load.pickup, "load.pickup", "Pickup date is missing."),
    ...req(load.delivery, "load.delivery", "Delivery date is missing."),
    ...req(load.rate, "load.rate", "Line-haul rate must be greater than zero."),
    ...req(load.miles, "load.miles", "Mileage is required to show a rate per mile."),
    ...(load.driver
      ? []
      : [{ field: "load.driver", message: "No driver assigned.", level: "warning" as const }]),
    ...(load.truckId
      ? []
      : [{ field: "load.truck", message: "No truck assigned.", level: "warning" as const }]),
    ...(load.commodity
      ? []
      : [
          {
            field: "load.commodity",
            message: "Commodity description is blank.",
            level: "warning" as const,
          },
        ]),
  ];
}

export function validateInvoice(
  load: Load,
  client: Client | undefined,
  settings: TmsSettings,
): Issue[] {
  return [...validateLoad(load), ...validateClient(client, load.client), ...validateCompany(settings)];
}

export function validateReceipt(
  load: Load,
  client: Client | undefined,
  settings: TmsSettings,
): Issue[] {
  const base = validateInvoice(load, client, settings);
  if (load.invoiceStatus === "Paid" && !load.paidDate)
    base.push({
      field: "load.paidDate",
      message: "Marked paid but no payment date recorded.",
      level: "warning",
    });
  if (load.invoiceStatus !== "Paid")
    base.push({
      field: "load.invoiceStatus",
      message: "No payment recorded — this will print as a statement, not a receipt.",
      level: "warning",
    });
  return base;
}

export const errorsOf = (issues: Issue[]) => issues.filter((i) => i.level === "error");
export const warningsOf = (issues: Issue[]) => issues.filter((i) => i.level === "warning");
