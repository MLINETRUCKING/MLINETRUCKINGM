/**
 * One field list per record type drives the zod schema, the form and the table,
 * so adding a field means editing one line.
 */
export type FieldKind = "text" | "date" | "number" | "select" | "textarea" | "rel";
export type Rel = "driver" | "truck" | "trailer" | "broker";
export interface Field {
  name: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  options?: readonly (readonly [string, string])[];
  /** For kind "rel": which record list to pick from. */
  rel?: Rel;
  /** Shown in the list table. */
  column?: boolean;
  /** Form section heading. */
  group: string;
  /** Required when creating a record (older records may lack it). */
  requiredNew?: boolean;
  /** Not shown in the form (set by the server). */
  hidden?: boolean;
  /** Only show when another field has one of these values. */
  when?: { field: string; is: readonly string[] };
}

const STATUS = [["ACTIVE", "Active"], ["OUT_OF_SERVICE", "Out of service"], ["INACTIVE", "Inactive"]] as const;
const OWNERSHIP = [["COMPANY", "Company"], ["OWNER_OPERATOR", "Owner-operator"], ["LEASED", "Rented / leased"]] as const;

export const DRIVER_FIELDS: Field[] = [
  { name: "name", label: "Full name", kind: "text", required: true, column: true, group: "Profile" },
  { name: "type", label: "Type", kind: "select", options: [["COMPANY", "Company driver"], ["OWNER_OPERATOR", "Owner-operator"]], column: true, group: "Profile" },
  { name: "active", label: "Status", kind: "select", options: [["true", "Active"], ["false", "Inactive"]], column: true, group: "Profile" },
  { name: "phone", label: "Phone", kind: "text", column: true, group: "Profile" },
  { name: "email", label: "Email", kind: "text", group: "Profile" },
  { name: "address", label: "Address", kind: "text", group: "Profile" },
  { name: "hiredOn", label: "Hired on", kind: "date", group: "Profile" },
  { name: "truckId", label: "Assigned truck", kind: "rel", rel: "truck", column: true, group: "Profile" },
  { name: "cdlNumber", label: "CDL number", kind: "text", group: "License" },
  { name: "cdlState", label: "CDL state", kind: "text", group: "License" },
  { name: "cdlClass", label: "CDL class", kind: "select", options: [["A", "A"], ["B", "B"], ["C", "C"]], group: "License" },
  { name: "cdlExpires", label: "CDL expires", kind: "date", column: true, group: "License" },
  { name: "medicalExpires", label: "Medical card expires", kind: "date", column: true, group: "License" },
  { name: "payType", label: "Pay method", kind: "select", options: [["PERCENT", "% of gross to driver"], ["PER_MILE", "Per mile"], ["FLAT", "Flat per load"]], group: "Pay agreement" },
  { name: "payRate", label: "Rate (% to driver, $/mile or $/load)", kind: "number", required: true, group: "Pay agreement" },
  { name: "payPeriod", label: "Pay period", kind: "select", options: [["WEEKLY", "Weekly"], ["BIWEEKLY", "Every two weeks"]], group: "Pay agreement" },
  { name: "payTrigger", label: "Paid when", kind: "select", options: [["CUSTOMER_PAID", "After the customer pays"], ["DAYS_AFTER_PAPERWORK", "Days after paperwork"]], group: "Pay agreement" },
  { name: "payTriggerDays", label: "Days after paperwork", kind: "number", group: "Pay agreement", when: { field: "payTrigger", is: ["DAYS_AFTER_PAPERWORK"] } },
  { name: "escrowTarget", label: "Escrow target ($)", kind: "number", group: "Pay agreement", when: { field: "type", is: ["OWNER_OPERATOR"] } },
  { name: "notes", label: "Notes", kind: "textarea", group: "Notes" },
];

export const TRUCK_FIELDS: Field[] = [
  { name: "unit", label: "Unit #", kind: "text", required: true, column: true, group: "Truck" },
  { name: "make", label: "Make", kind: "text", column: true, group: "Truck" },
  { name: "model", label: "Model", kind: "text", group: "Truck" },
  { name: "year", label: "Year", kind: "number", column: true, group: "Truck" },
  { name: "vin", label: "VIN", kind: "text", group: "Truck" },
  { name: "plate", label: "Plate", kind: "text", column: true, group: "Truck" },
  { name: "plateState", label: "Plate state", kind: "text", group: "Truck" },
  { name: "ownership", label: "Ownership", kind: "select", options: OWNERSHIP, column: true, group: "Truck" },
  { name: "status", label: "Status", kind: "select", options: STATUS, column: true, group: "Truck" },
  { name: "annualInspection", label: "Next inspection due (O/O every 4 months)", kind: "date", column: true, group: "Compliance" },
  { name: "registrationExpires", label: "Registration / cab card expires", kind: "date", group: "Compliance" },
  { name: "notes", label: "Notes", kind: "textarea", group: "Notes" },
];

export const TRAILER_FIELDS: Field[] = [
  { name: "unit", label: "Unit #", kind: "text", required: true, column: true, group: "Trailer" },
  { name: "type", label: "Type", kind: "select", options: [["DRY_VAN", "Dry van"], ["REEFER", "Reefer"], ["FLATBED", "Flatbed"], ["STEP_DECK", "Step deck"], ["OTHER", "Other"]], column: true, group: "Trailer" },
  { name: "year", label: "Year", kind: "number", column: true, group: "Trailer" },
  { name: "vin", label: "VIN", kind: "text", group: "Trailer" },
  { name: "plate", label: "Plate", kind: "text", column: true, group: "Trailer" },
  { name: "plateState", label: "Plate state", kind: "text", group: "Trailer" },
  { name: "ownership", label: "Ownership", kind: "select", options: OWNERSHIP, group: "Trailer" },
  { name: "status", label: "Status", kind: "select", options: STATUS, column: true, group: "Trailer" },
  { name: "annualInspection", label: "Next inspection due (O/O every 4 months)", kind: "date", column: true, group: "Compliance" },
  { name: "registrationExpires", label: "Registration expires", kind: "date", group: "Compliance" },
  { name: "insuranceExpires", label: "Trailer insurance expires", kind: "date", column: true, group: "Compliance" },
  { name: "rentedFrom", label: "Rented from", kind: "text", group: "Rental", when: { field: "ownership", is: ["LEASED"] } },
  { name: "rentMonthly", label: "Rent per month ($)", kind: "number", group: "Rental", when: { field: "ownership", is: ["LEASED"] } },
  { name: "rentalEnds", label: "Rental ends", kind: "date", group: "Rental", when: { field: "ownership", is: ["LEASED"] } },
  { name: "notes", label: "Notes", kind: "textarea", group: "Notes" },
];

export const BROKER_FIELDS: Field[] = [
  { name: "name", label: "Broker / customer", kind: "text", required: true, column: true, group: "Broker" },
  { name: "mc", label: "MC #", kind: "text", column: true, group: "Broker" },
  { name: "dot", label: "DOT #", kind: "text", group: "Broker" },
  { name: "phone", label: "Phone", kind: "text", column: true, group: "Broker" },
  { name: "email", label: "Email (invoices)", kind: "text", group: "Broker" },
  { name: "billingAddress", label: "Billing address", kind: "textarea", group: "Broker" },
  { name: "doNotUse", label: "Booking", kind: "select", options: [["false", "OK to book"], ["true", "Do not use"]], column: true, group: "Broker" },
  { name: "notes", label: "Notes (payment history, issues)", kind: "textarea", group: "Notes" },
];

export const LOAD_STATUS = [["BOOKED", "Booked"], ["IN_TRANSIT", "In transit"], ["DELIVERED", "Delivered"], ["INVOICED", "Invoiced"], ["PAID", "Paid"], ["CANCELLED", "Cancelled"]] as const;

export const US_STATES = [
  "AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO",
  "MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY",
].map((s) => [s, s] as const);

export const LOAD_FIELDS: Field[] = [
  { name: "loadNumber", label: "Company load #", kind: "text", required: true, column: true, group: "Load" },
  { name: "brokerLoadNumber", label: "Broker load #", kind: "text", column: true, group: "Load" },
  { name: "poNumber", label: "PO #", kind: "text", group: "Load" },
  { name: "brokerId", label: "Broker", kind: "rel", rel: "broker", column: true, group: "Load" },
  { name: "bookedBy", label: "Booked by", kind: "text", group: "Load" },
  { name: "lane", label: "Route", kind: "text", column: true, hidden: true, group: "Load" },
  { name: "pickupCity", label: "Pickup city", kind: "text", requiredNew: true, group: "Route" },
  { name: "pickupState", label: "Pickup state", kind: "select", options: US_STATES, requiredNew: true, group: "Route" },
  { name: "pickupDate", label: "Pickup date", kind: "date", column: true, group: "Route" },
  { name: "deliveryCity", label: "Delivery city", kind: "text", requiredNew: true, group: "Route" },
  { name: "deliveryState", label: "Delivery state", kind: "select", options: US_STATES, requiredNew: true, group: "Route" },
  { name: "deliveryDate", label: "Delivery date", kind: "date", group: "Route" },
  { name: "driverId", label: "Driver", kind: "rel", rel: "driver", column: true, group: "Assignment" },
  { name: "truckId", label: "Truck", kind: "rel", rel: "truck", group: "Assignment" },
  { name: "trailerId", label: "Trailer", kind: "rel", rel: "trailer", group: "Assignment" },
  { name: "rate", label: "Rate ($)", kind: "number", required: true, column: true, group: "Money & miles" },
  { name: "detention", label: "Detention ($)", kind: "number", group: "Money & miles" },
  { name: "extras", label: "Extras: lumper, layover, TONU ($)", kind: "number", group: "Money & miles" },
  { name: "loadedMiles", label: "Loaded miles", kind: "number", group: "Money & miles" },
  { name: "deadheadMiles", label: "Deadhead (empty) miles", kind: "number", group: "Money & miles" },
  { name: "status", label: "Status", kind: "select", options: LOAD_STATUS, column: true, group: "Billing" },
  { name: "invoicedOn", label: "Invoiced on", kind: "date", group: "Billing" },
  { name: "fundedOn", label: "Funded on", kind: "date", group: "Billing" },
  { name: "paidOn", label: "Paid on", kind: "date", group: "Billing" },
  { name: "amountPaid", label: "Amount paid ($)", kind: "number", group: "Billing" },
  { name: "notes", label: "Notes", kind: "textarea", group: "Notes" },
];

export const EXPENSE_CATEGORIES = [
  ["REPAIR", "Repair"], ["MAINTENANCE", "Maintenance / PM"], ["TIRES", "Tires"], ["TOLLS", "Tolls"], ["INSURANCE", "Insurance"],
  ["PERMITS", "Permits & registration"], ["ELD", "ELD"], ["PARKING", "Parking"], ["TRUCK_PAYMENT", "Truck payment / lease"],
  ["TRAILER_RENT", "Trailer rent"], ["DISPATCH", "Dispatch & office"], ["FACTORING", "Factoring fee"], ["OTHER", "Other"],
] as const;

export const EXPENSE_FIELDS: Field[] = [
  { name: "date", label: "Date", kind: "date", required: true, column: true, group: "Expense" },
  { name: "category", label: "Category", kind: "select", options: EXPENSE_CATEGORIES, required: true, column: true, group: "Expense" },
  { name: "vendor", label: "Vendor", kind: "text", column: true, group: "Expense" },
  { name: "amount", label: "Amount ($)", kind: "number", required: true, column: true, group: "Expense" },
  { name: "truckId", label: "Truck", kind: "rel", rel: "truck", column: true, group: "Expense" },
  { name: "driverId", label: "Driver", kind: "rel", rel: "driver", group: "Expense" },
  { name: "notes", label: "Notes", kind: "textarea", group: "Notes" },
];

export const FUEL_FIELDS: Field[] = [
  { name: "date", label: "Date", kind: "date", required: true, column: true, group: "Fuel" },
  { name: "truckId", label: "Truck", kind: "rel", rel: "truck", column: true, requiredNew: true, group: "Fuel" },
  { name: "driverId", label: "Driver", kind: "rel", rel: "driver", group: "Fuel" },
  { name: "location", label: "Station", kind: "text", column: true, group: "Fuel" },
  { name: "state", label: "State (for IFTA)", kind: "select", options: US_STATES, column: true, group: "Fuel" },
  { name: "gallons", label: "Gallons", kind: "number", required: true, column: true, group: "Fuel" },
  { name: "amount", label: "Total ($)", kind: "number", required: true, column: true, group: "Fuel" },
  { name: "odometer", label: "Odometer", kind: "number", group: "Fuel" },
  { name: "reefer", label: "Reefer fuel", kind: "select", options: [["false", "Truck"], ["true", "Reefer"]], group: "Fuel" },
  { name: "notes", label: "Notes", kind: "textarea", group: "Notes" },
];

/** Extra read-only columns worked out on the server. */
export const COMPUTED: Partial<Record<Entity, readonly (readonly [string, string])[]>> = {
  load: [["ratePerMile", "$/mile"], ["deadheadPct", "Deadhead %"]],
  fuel: [["pricePerGallon", "$/gal"], ["mpg", "MPG"]],
};

export const FIELDS = { driver: DRIVER_FIELDS, truck: TRUCK_FIELDS, trailer: TRAILER_FIELDS, broker: BROKER_FIELDS, load: LOAD_FIELDS, expense: EXPENSE_FIELDS, fuel: FUEL_FIELDS } as const;
export type Entity = "driver" | "truck" | "trailer" | "broker" | "load" | "expense" | "fuel";
export const ENTITIES = ["driver", "truck", "trailer", "broker", "load", "expense", "fuel"] as const;

/** Starting values for a new record. Company drivers: 25% weekly. Owner-operators: 90% (10% company cut), every two weeks. */
export function defaults(entity: Entity, values: Record<string, string> = {}): Record<string, string> {
  if (entity === "driver") {
    const oo = values.type === "OWNER_OPERATOR";
    return { type: "COMPANY", active: "true", payType: "PERCENT", payTrigger: "CUSTOMER_PAID", ...values, payRate: oo ? "90" : "25", payPeriod: oo ? "BIWEEKLY" : "WEEKLY" };
  }
  if (entity === "truck") return { ownership: "COMPANY", status: "ACTIVE" };
  if (entity === "trailer") return { type: "DRY_VAN", ownership: "COMPANY", status: "ACTIVE" };
  if (entity === "broker") return { doNotUse: "false" };
  const today = new Date().toISOString().slice(0, 10);
  if (entity === "expense") return { date: today, category: "REPAIR" };
  if (entity === "fuel") return { date: today, reefer: "false" };
  return { status: "BOOKED", pickupDate: today };
}
