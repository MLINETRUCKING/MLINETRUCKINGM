/** Fill these in with your own business details. */
export const BUSINESS = {
  name: "M-LINE LINK OPERATION LLC",
  short: "M-LINE LINK OPERATION",
  owner: "",
  address: "",
  phone: "",
  email: "",
  mc: "",
  dot: "",
  ein: "",
};

export type LoadStatus = "Booked" | "In transit" | "Delivered" | "Invoiced";

/** Rate confirmation document kept with the load (stored as a data URL). */
export interface LoadDocument {
  name: string;
  type: string;
  size: number;
  addedOn: string;
  dataUrl: string;
}

export interface Load {
  id: string;
  /** Company load number — auto-sequenced, overridable. Falls back to id. */
  loadNumber?: string;
  /** Load number printed on the broker's rate confirmation. */
  brokerLoadNumber?: string;
  brokerName?: string;
  /** Broker MC number, kept purely as a record. */
  brokerMc?: string;
  /** Attached rate confirmation. */
  rateCon?: LoadDocument;
  client: string;
  origin: string;
  destination: string;
  miles: number;
  pickup: string;
  delivery: string;
  driver: string;
  rate: number;
  /** Fuel surcharge portion of the load, separate from line haul. */
  fuelSurcharge?: number;
  status: LoadStatus;
  commodity: string;
  weightLbs: number;
  truckId?: string;
  invoiceStatus?: "Not invoiced" | "Sent" | "Paid";
  invoiceDate?: string;
  paidDate?: string;
  invoiceNumber?: string;
  receiptNumber?: string;
  /** Intermediate stops, in order, between origin and destination. */
  stops?: string[];
  poNumber?: string;
  accessorials?: number;
  accessorialNote?: string;
  notes?: string;
  /** Manual pay-period override — Monday (ISO) of the week this load settles in. */
  settlementWeek?: string;
}


export const LOADS: Load[] = [];


export interface Client {
  id: string;
  name: string;
  contact: string;
  phone: string;
  email: string;
  address: string;
  terms: string;
  openBalance: number;
}

export const CLIENTS: Client[] = [];

export type DriverType = "Owner operator" | "Company driver";
export type PayFrequency = "Weekly" | "Biweekly";
/** Percentage applied to gross (line haul + fuel surcharge) or line haul only. */
export type PercentBasis = "gross" | "linehaul";

export interface FixedDeduction {
  id: string;
  label: string;
  amount: number;
}

export interface Employee {
  id: string;
  name: string;
  role: string;
  cdl: string;
  phone: string;
  payType: "Per mile" | "Percentage" | "Hourly";
  payRate: number;
  hiredOn: string;
  status: "Active" | "On leave";
  /** Owner operator: you keep this percent. Company driver: they earn this percent. */
  driverType?: DriverType;
  percent?: number;
  percentBasis?: PercentBasis;
  payFrequency?: PayFrequency;
  fixedDeductions?: FixedDeduction[];
}

export const EMPLOYEES: Employee[] = [];

export interface DeductionLine {
  id: string;
  label: string;
  amount: number;
  /** Auto-generated lines (like period fuel) are recalculated, not typed by hand. */
  auto?: boolean;
}

export interface Settlement {
  id: string;
  employeeId: string;
  driverName: string;
  /** Monday (ISO) of the first week in the period. */
  periodStart: string;
  /** Sunday (ISO) of the last week in the period. */
  periodEnd: string;
  weeks: number;
  loadIds: string[];
  deductions: DeductionLine[];
  status: "Open" | "Paid";
  createdAt: string;
  note?: string;
}

export const SETTLEMENTS: Settlement[] = [];


export interface Activity {
  id: string;
  when: string;
  text: string;
  kind: "Load" | "Invoice" | "Document" | "Maintenance" | "Payroll";
}

export const ACTIVITY: Activity[] = [];

export interface Doc {
  id: string;
  title: string;
  meta: string;
  href: string;
}

export const RECENT_DOCS: Doc[] = [];

let ACTIVE_CURRENCY = "USD";

/** Set from settings so every formatted amount follows the configured currency. */
export const setMoneyCurrency = (c: string) => {
  ACTIVE_CURRENCY = c || "USD";
};

export const money = (n: number) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: ACTIVE_CURRENCY,
    minimumFractionDigits: 2,
  });

export const shortDate = (iso: string) =>
  new Date(iso + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });

/* ————— fleet, expenses, maintenance, IFTA ————— */

export interface Truck {
  id: string;
  unit: string;
  year: number;
  make: string;
  model: string;
  vin: string;
  plate: string;
  odometer: number;
  lastServiceMiles: number;
  serviceIntervalMiles: number;
  status: "Active" | "In shop" | "Out of service";
}

export const TRUCKS: Truck[] = [];

export type ExpenseCategory =
  | "Fuel"
  | "Tolls"
  | "Repairs"
  | "Insurance"
  | "Permits"
  | "Other";

export interface Expense {
  id: string;
  date: string;
  category: ExpenseCategory;
  truckId: string;
  loadId: string;
  state: string;
  vendor: string;
  gallons: number;
  amount: number;
  note: string;
  /** Driver the transaction belongs to (employee name). */
  driver?: string;

}

export const EXPENSES: Expense[] = [];

export interface MaintenanceRecord {
  id: string;
  truckId: string;
  date: string;
  odometer: number;
  type: string;
  vendor: string;
  cost: number;
  note: string;
}

export const MAINTENANCE: MaintenanceRecord[] = [];

export interface IftaEntry {
  id: string;
  quarter: string;
  state: string;
  miles: number;
  taxPaidGallons: number;
}

export const IFTA: IftaEntry[] = [];

/** Cents-per-mile IFTA tax rates by jurisdiction (diesel, 2026 Q3 reference). */
export const IFTA_RATES: Record<string, number> = {
  OH: 0.47, IN: 0.57, IL: 0.622, KY: 0.286, MO: 0.27, TN: 0.27,
  PA: 0.741, MI: 0.472, WI: 0.329, IA: 0.325, WV: 0.372, NY: 0.4155,
};

export const MPG_TARGET = 6.6;

export const STATES = Object.keys(IFTA_RATES);
