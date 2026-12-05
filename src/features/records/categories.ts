export type RecordKind = "driver" | "truck" | "trailer";

/** Document categories per record, in filing order. */
export const DOC_CATEGORIES: Record<RecordKind, [string, string][]> = {
  driver: [
    ["CONTRACT", "Contract / lease agreement"],
    ["APPLICATION", "Employment application"],
    ["CDL", "CDL"],
    ["MEDICAL", "Medical card"],
    ["MVR", "MVR"],
    ["DRUG", "Drug & alcohol"],
    ["ROAD_TEST", "Road test"],
    ["TAX", "W-9 / W-4"],
    ["OTHER", "Other"],
  ],
  truck: [
    ["REGISTRATION", "Registration"],
    ["INSURANCE", "Insurance"],
    ["LEASE", "Lease agreement"],
    ["TITLE", "Title"],
    ["ANNUAL", "Annual inspection"],
    ["PERMITS", "IFTA / IRP / permits"],
    ["REPAIR", "Repair invoice"],
    ["OTHER", "Other"],
  ],
  trailer: [
    ["REGISTRATION", "Registration"],
    ["INSURANCE", "Insurance"],
    ["RENTAL", "Rental agreement"],
    ["TITLE", "Title"],
    ["ANNUAL", "Annual inspection"],
    ["OTHER", "Other"],
  ],
};

export const categoryLabel = (kind: RecordKind, c: string | null) =>
  DOC_CATEGORIES[kind].find((x) => x[0] === c)?.[1] ?? "Other";
