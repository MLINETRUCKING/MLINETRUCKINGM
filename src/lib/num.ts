/** Prisma Decimal (or null) → plain number for the UI. */
export function num(v: { toString(): string } | number | null | undefined): number {
  if (v === null || v === undefined) return 0;
  const n = typeof v === "number" ? v : Number(v.toString());
  return Number.isFinite(n) ? n : 0;
}

export function optNum(v: { toString(): string } | number | null | undefined): number | undefined {
  return v === null || v === undefined ? undefined : num(v);
}

/** Trim and collapse case for name matching ("  James " ≡ "james"). */
export const normName = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();
