import { z } from "zod";

/**
 * Input validation for everything the browser sends to the server. Shapes match the
 * app's existing record types; numbers are coerced, unknown keys are dropped.
 */

const ref = z.string().trim().min(1).max(64);
const str = (max = 500) => z.string().max(max).optional().default("");
const optStr = (max = 500) => z.string().max(max).optional();
const money = z.coerce.number().finite().min(-1e9).max(1e9);
const optMoney = money.optional();
const int = z.coerce.number().finite().min(0).max(1e9);
const date = z.string().max(32).optional().default("");
// Rate-con scans are kept inline until file storage moves to R2; Vercel caps requests at ~4.5 MB.
const dataUrl = z.string().max(4_400_000).regex(/^data:/, "Attach a file.");

export const loadSchema = z.object({
  id: ref,
  loadNumber: optStr(64),
  brokerLoadNumber: optStr(64),
  brokerName: optStr(200),
  brokerMc: optStr(32),
  rateCon: z
    .object({
      name: z.string().max(255),
      type: z.string().max(128),
      size: int,
      addedOn: z.string().max(32),
      dataUrl,
    })
    .optional()
    .nullable()
    .transform((v) => v ?? undefined),
  client: str(200),
  origin: str(300),
  destination: str(300),
  miles: int.default(0),
  pickup: date,
  delivery: date,
  driver: str(200),
  rate: money.default(0),
  fuelSurcharge: optMoney,
  status: z.enum(["Booked", "In transit", "Delivered", "Invoiced"]).catch("Booked"),
  commodity: str(200),
  weightLbs: int.default(0),
  truckId: optStr(64),
  invoiceStatus: z.enum(["Not invoiced", "Sent", "Paid"]).optional().catch("Not invoiced"),
  invoiceDate: optStr(32),
  paidDate: optStr(32),
  invoiceNumber: optStr(64),
  receiptNumber: optStr(64),
  stops: z.array(z.string().max(300)).max(50).optional(),
  poNumber: optStr(64),
  accessorials: optMoney,
  accessorialNote: optStr(500),
  notes: optStr(5000),
  settlementWeek: optStr(32),
});

export const clientSchema = z.object({
  id: ref,
  name: z.string().trim().min(1).max(200),
  contact: str(200),
  phone: str(64),
  email: str(200),
  address: str(500),
  terms: str(64),
  openBalance: money.default(0),
});

const fixedDeduction = z.object({ id: z.string().max(64).default(""), label: str(200), amount: money.default(0) });

export const employeeSchema = z.object({
  id: ref,
  name: z.string().trim().min(1).max(200),
  role: str(100),
  cdl: str(64),
  phone: str(64),
  payType: z.enum(["Per mile", "Percentage", "Hourly"]).catch("Per mile"),
  payRate: money.default(0),
  hiredOn: date,
  status: z.enum(["Active", "On leave"]).catch("Active"),
  driverType: z.enum(["Owner operator", "Company driver"]).optional().catch(undefined),
  percent: optMoney,
  percentBasis: z.enum(["gross", "linehaul"]).optional().catch(undefined),
  payFrequency: z.enum(["Weekly", "Biweekly"]).optional().catch(undefined),
  fixedDeductions: z.array(fixedDeduction).max(50).optional(),
});

export const truckSchema = z.object({
  id: ref,
  unit: str(64),
  year: z.coerce.number().int().min(0).max(3000).default(0),
  make: str(100),
  model: str(100),
  vin: str(64),
  plate: str(32),
  odometer: int.default(0),
  lastServiceMiles: int.default(0),
  serviceIntervalMiles: int.default(25000),
  status: z.enum(["Active", "In shop", "Out of service"]).catch("Active"),
});

export const expenseSchema = z.object({
  id: ref,
  date,
  category: z.enum(["Fuel", "Tolls", "Repairs", "Insurance", "Permits", "Other"]).catch("Other"),
  truckId: str(64),
  loadId: str(64),
  state: str(8),
  vendor: str(200),
  gallons: money.default(0),
  amount: money.default(0),
  note: str(2000),
  driver: optStr(200),
});

export const maintenanceSchema = z.object({
  id: ref,
  truckId: z.string().max(64),
  date,
  odometer: int.default(0),
  type: str(200),
  vendor: str(200),
  cost: money.default(0),
  note: str(2000),
});

export const iftaSchema = z.object({
  id: ref,
  quarter: str(16),
  state: str(8),
  miles: int.default(0),
  taxPaidGallons: money.default(0),
});

export const settlementSchema = z.object({
  id: ref,
  employeeId: str(64),
  driverName: str(200),
  periodStart: date,
  periodEnd: date,
  weeks: z.coerce.number().int().min(1).max(52).default(1),
  loadIds: z.array(z.string().max(64)).max(500).default([]),
  deductions: z
    .array(z.object({ id: z.string().max(64).default(""), label: str(200), amount: money.default(0), auto: z.boolean().optional() }))
    .max(100)
    .default([]),
  status: z.enum(["Open", "Paid"]).catch("Open"),
  createdAt: date,
  note: optStr(2000),
});

export const settingsSchema = z.object({
  company: z.object({
    name: str(200),
    owner: str(200),
    address: str(500),
    phone: str(64),
    email: str(200),
    mc: str(32),
    dot: str(32),
    ein: str(32),
  }),
  currency: z.enum(["USD", "CAD", "MXN", "EUR"]).catch("USD"),
  taxLabel: str(64),
  taxRate: z.coerce.number().min(0).max(100).default(0),
  defaultTerms: str(64),
  fuelSurchargePerMile: z.coerce.number().min(0).max(100).default(0),
  invoicePrefix: str(16),
  invoiceNext: z.coerce.number().int().min(1).max(1e9).default(1001),
  receiptPrefix: str(16),
  receiptNext: z.coerce.number().int().min(1).max(1e9).default(1001),
  pad: z.coerce.number().int().min(0).max(10).default(4),
  numberReset: z.enum(["never", "yearly", "monthly"]).catch("never"),
  sequencePeriod: str(16),
  onboarded: z.boolean().default(false),
});

export const KIND_SCHEMAS = {
  loads: loadSchema,
  clients: clientSchema,
  employees: employeeSchema,
  trucks: truckSchema,
  expenses: expenseSchema,
  maintenance: maintenanceSchema,
  ifta: iftaSchema,
  settlements: settlementSchema,
} as const;

export type Kind = keyof typeof KIND_SCHEMAS;
export const KINDS = Object.keys(KIND_SCHEMAS) as Kind[];
export const kindSchema = z.enum(KINDS as [Kind, ...Kind[]]);
