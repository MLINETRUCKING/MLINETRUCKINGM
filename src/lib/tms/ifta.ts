import { IFTA_RATES, type IftaEntry } from "./data";

export function computeIfta(rows: IftaEntry[], fallbackMpg: number) {
  const totalMiles = rows.reduce((s, r) => s + r.miles, 0);
  const totalGallons = rows.reduce((s, r) => s + r.taxPaidGallons, 0);
  const fleetMpg = totalGallons > 0 ? totalMiles / totalGallons : fallbackMpg;
  const lines = rows.map((r) => {
    const taxable = fleetMpg > 0 ? r.miles / fleetMpg : 0;
    const rate = IFTA_RATES[r.state] ?? 0;
    const net = (taxable - r.taxPaidGallons) * rate;
    return { ...r, taxable, rate, net };
  });
  const netDue = lines.reduce((s, l) => s + l.net, 0);
  return { lines, totalMiles, totalGallons, fleetMpg, netDue };
}
