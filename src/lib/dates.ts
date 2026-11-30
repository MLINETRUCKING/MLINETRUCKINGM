/** Business dates travel as "YYYY-MM-DD" strings and are stored as Postgres DATE. */

export function toDbDate(v: string | null | undefined): Date | null {
  if (!v) return null;
  const s = v.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function fromDbDate(d: Date | null | undefined): string {
  return d ? d.toISOString().slice(0, 10) : "";
}

export function todayIso() {
  return new Date().toISOString().slice(0, 10);
}
