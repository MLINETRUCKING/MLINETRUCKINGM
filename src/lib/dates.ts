/** Show a stored date (YYYY-MM-DD or ISO) as MM/DD/YYYY. Anything else comes back unchanged. */
export function mdy(v: unknown): string {
  if (v == null || v === "") return "";
  const s = v instanceof Date ? v.toISOString() : String(v);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? `${m[2]}/${m[3]}/${m[1]}` : s;
}
