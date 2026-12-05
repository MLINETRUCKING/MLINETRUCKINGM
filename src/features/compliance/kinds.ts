export type Subject = "DRIVER" | "TRUCK" | "TRAILER" | "COMPANY";

/** What can be tracked for each kind of subject. */
export const KINDS: Record<Subject, readonly (readonly [string, string])[]> = {
  DRIVER: [
    ["DRUG_TEST", "Drug & alcohol test"],
    ["CLEARINGHOUSE", "Clearinghouse query"],
    ["MVR", "MVR (annual)"],
    ["ANNUAL_REVIEW", "Annual driving record review"],
    ["ROAD_TEST", "Road test"],
    ["EMPLOYMENT_VERIFICATION", "Employment verification"],
    ["OTHER", "Other"],
  ],
  TRUCK: [
    ["IRP_CAB_CARD", "IRP cab card"],
    ["INSURANCE", "Insurance"],
    ["PM_SERVICE", "PM service"],
    ["OTHER", "Other"],
  ],
  TRAILER: [
    ["INSURANCE", "Insurance"],
    ["PM_SERVICE", "PM service"],
    ["OTHER", "Other"],
  ],
  COMPANY: [
    ["IFTA", "IFTA quarterly return"],
    ["UCR", "UCR registration"],
    ["FORM_2290", "Form 2290 (HVUT)"],
    ["INSURANCE", "Company insurance"],
    ["STATE_PERMITS", "State permits (NY, KY, CT …)"],
    ["BOC3", "BOC-3 / MC filing"],
    ["OTHER", "Other"],
  ],
};

/** Dates kept on the driver/truck/trailer records themselves. */
export const FIELD_KINDS: Record<string, string> = {
  cdlExpires: "CDL",
  medicalExpires: "Medical card",
  annualInspection: "Inspection",
  registrationExpires: "Registration",
  insuranceExpires: "Trailer insurance",
  rentalEnds: "Trailer rental ends",
};

export function kindLabel(subject: Subject, kind: string) {
  return KINDS[subject].find((k) => k[0] === kind)?.[1] ?? FIELD_KINDS[kind] ?? kind;
}

export type Urgency = "overdue" | "week" | "month" | "ok";
export function urgency(days: number): Urgency {
  return days < 0 ? "overdue" : days <= 7 ? "week" : days <= 30 ? "month" : "ok";
}
