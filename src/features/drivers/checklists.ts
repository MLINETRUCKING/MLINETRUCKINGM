/**
 * Onboarding and offboarding steps, following the FMCSA driver qualification (DQ) file rules
 * (49 CFR 391), drug & alcohol testing (49 CFR 382) and the leasing rules for owner-operators
 * (49 CFR 376). `who` limits a step to company drivers (COMPANY) or owner-operators (OO).
 */
export interface Step {
  key: string;
  label: string;
  rule?: string;
  who?: "COMPANY" | "OO";
  /** Asks for an expiry / follow-up date when done. */
  expires?: boolean;
  /** A signed contract or form to keep on file. */
  doc?: boolean;
  group: string;
}

export const ONBOARDING: Step[] = [
  { key: "application", label: "Employment application (signed)", rule: "§391.21", doc: true, group: "Driver qualification file" },
  { key: "cdl", label: "CDL copy, front and back", rule: "§391.51(b)", doc: true, expires: true, group: "Driver qualification file" },
  { key: "mvr", label: "MVR from every state licensed in the last 3 years", rule: "§391.23(a)(1)", doc: true, group: "Driver qualification file" },
  { key: "sph", label: "Safety performance history from employers of the last 3 years", rule: "§391.23(a)(2)", doc: true, group: "Driver qualification file" },
  { key: "road_test", label: "Road test certificate (or CDL accepted instead)", rule: "§391.31", doc: true, group: "Driver qualification file" },
  { key: "medical", label: "Medical examiner's certificate, verified on the National Registry", rule: "§391.43, §391.51(b)(7)", doc: true, expires: true, group: "Driver qualification file" },
  { key: "violations_cert", label: "Annual certification of violations", rule: "§391.27", doc: true, expires: true, group: "Driver qualification file" },
  { key: "clearinghouse_consent", label: "Clearinghouse consent given in the driver's account", rule: "§382.703", group: "Drug & alcohol" },
  { key: "clearinghouse_query", label: "Clearinghouse full pre-employment query: no violations", rule: "§382.701(a)", doc: true, group: "Drug & alcohol" },
  { key: "drug_test", label: "Pre-employment drug test: negative result before first dispatch", rule: "§382.301", doc: true, group: "Drug & alcohol" },
  { key: "prior_dot_tests", label: "Previous employers' drug & alcohol records requested (3 years)", rule: "§40.25", doc: true, group: "Drug & alcohol" },
  { key: "policy_receipt", label: "Drug & alcohol policy received (signed)", rule: "§382.601", doc: true, group: "Drug & alcohol" },
  { key: "random_pool", label: "Added to the random testing pool (consortium, e.g. OOIDA)", rule: "§382.305", group: "Drug & alcohol" },
  { key: "lease", label: "Lease agreement signed: pay terms, deductions, escrow, insurance", rule: "§376.12", who: "OO", doc: true, group: "Contracts" },
  { key: "w9", label: "W-9", who: "OO", doc: true, group: "Contracts" },
  { key: "equipment_receipt", label: "Equipment receipt for the leased truck", rule: "§376.11(b)", who: "OO", doc: true, group: "Contracts" },
  { key: "bobtail", label: "Bobtail / non-trucking liability certificate", who: "OO", doc: true, expires: true, group: "Contracts" },
  { key: "occ_acc", label: "Occupational accident insurance certificate", who: "OO", doc: true, expires: true, group: "Contracts" },
  { key: "truck_inspection", label: "Truck's annual DOT inspection on file", rule: "§396.17", who: "OO", doc: true, expires: true, group: "Contracts" },
  { key: "offer", label: "Offer letter / employment agreement (25% pay)", who: "COMPANY", doc: true, group: "Contracts" },
  { key: "w4", label: "W-4", who: "COMPANY", doc: true, group: "Contracts" },
  { key: "i9", label: "I-9 work eligibility", who: "COMPANY", doc: true, group: "Contracts" },
  { key: "direct_deposit", label: "Direct deposit form", doc: true, group: "Setup" },
  { key: "insurance_add", label: "Added to the company's auto liability policy", group: "Setup" },
  { key: "eld", label: "ELD account created", group: "Setup" },
  { key: "fuel_card", label: "Fuel card issued", group: "Setup" },
  { key: "emergency", label: "Emergency contact on file", group: "Setup" },
  { key: "app_login", label: "App login created (Settings)", group: "Setup" },
];

export const OFFBOARDING: Step[] = [
  { key: "notice", label: "Last day and reason recorded", group: "Separation" },
  { key: "equipment", label: "Fuel card, ELD tablet, keys, permits and placards returned", group: "Separation" },
  { key: "fuel_card_off", label: "Fuel card cancelled", group: "Separation" },
  { key: "eld_off", label: "ELD login deactivated", group: "Separation" },
  { key: "insurance_off", label: "Removed from the insurance policy", group: "Separation" },
  { key: "random_off", label: "Removed from the random testing pool", group: "Separation" },
  { key: "lease_end", label: "Lease termination letter; carrier ID removed, cab card returned", rule: "§376.12(e)", who: "OO", doc: true, group: "Lease" },
  { key: "escrow_refund", label: "Escrow refunded with a final accounting (within 45 days)", rule: "§376.12(k)(6)", who: "OO", doc: true, group: "Lease" },
  { key: "final_pay", label: "Final settlement paid", group: "Pay" },
  { key: "clearinghouse_report", label: "Any drug & alcohol violations reported to the Clearinghouse", rule: "§382.705", group: "Records" },
  { key: "login_off", label: "App login disabled (Settings)", group: "Records" },
  { key: "dq_retention", label: "DQ file kept 3 years after the last day", rule: "§391.51(c)", expires: true, group: "Records" },
];

export const PHASES = { ONBOARD: ONBOARDING, OFFBOARD: OFFBOARDING } as const;
export type Phase = keyof typeof PHASES;

export function stepsFor(phase: Phase, type: string) {
  const who = type === "OWNER_OPERATOR" ? "OO" : "COMPANY";
  return PHASES[phase].filter((s) => !s.who || s.who === who);
}

export const STAGE_LABEL = {
  APPLICANT: "Applicant",
  ONBOARDING: "Onboarding",
  ACTIVE: "Active",
  OFFBOARDING: "Offboarding",
  TERMINATED: "Former driver",
} as const;

export const INSPECTION_TYPES = [
  ["ANNUAL", "Annual DOT inspection"],
  ["ROADSIDE", "Roadside (CVSA)"],
  ["PM", "Preventive maintenance"],
  ["PRE_LEASE", "Pre-lease / onboarding"],
  ["OTHER", "Other"],
] as const;
export const INSPECTION_RESULTS = [
  ["PASS", "Passed"],
  ["DEFECTS", "Defects found"],
  ["OOS", "Out of service"],
] as const;
