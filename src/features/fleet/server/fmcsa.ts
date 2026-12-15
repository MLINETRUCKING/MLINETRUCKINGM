/** FMCSA QCMobile lookup by MC number. Server only: the web key never reaches the browser. */
export type FmcsaResult =
  | { ok: false; reason: string; saferUrl: string }
  | {
      ok: true;
      saferUrl: string;
      legalName: string | null;
      dbaName: string | null;
      dotNumber: string | null;
      allowedToOperate: boolean | null;
      brokerAuthority: string | null;
      outOfServiceDate: string | null;
      warnings: string[];
    };

const AUTH: Record<string, string> = { A: "Active", I: "Inactive", N: "None" };

export async function checkMc(mc: string): Promise<FmcsaResult> {
  const clean = mc.replace(/\D/g, "");
  const saferUrl = `https://safer.fmcsa.dot.gov/query.asp?query_type=queryCarrierSnapshot&query_param=MC_MX&query_string=${clean}`;
  if (!clean) return { ok: false, reason: "This broker has no MC number.", saferUrl };
  const key = process.env.FMCSA_WEBKEY;
  if (!key) return { ok: false, reason: "The FMCSA lookup isn't set up yet. Open SAFER to check by hand.", saferUrl };
  try {
    const res = await fetch(`https://mobile.fmcsa.dot.gov/qc/services/carriers/docket-number/${clean}?webKey=${encodeURIComponent(key)}`, {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { ok: false, reason: `FMCSA answered ${res.status}. Try again or check SAFER.`, saferUrl };
    const body = (await res.json()) as { content?: { carrier?: Record<string, unknown> }[] | { carrier?: Record<string, unknown> } };
    const list = Array.isArray(body.content) ? body.content : body.content ? [body.content] : [];
    const c = list[0]?.carrier;
    if (!c) return { ok: false, reason: `FMCSA has no record for MC ${clean}.`, saferUrl };
    const s = (k: string) => (c[k] == null || c[k] === "" ? null : String(c[k]));
    const allowed = s("allowedToOperate");
    const broker = s("brokerAuthorityStatus");
    const oos = s("oosDate");
    const warnings: string[] = [];
    if (allowed === "N") warnings.push("Not allowed to operate.");
    if (broker && broker !== "A") warnings.push(`Broker authority is ${AUTH[broker] ?? broker}.`);
    if (oos) warnings.push(`Out of service since ${oos}.`);
    if (broker !== "A") warnings.push(broker ? "" : "FMCSA did not confirm broker authority. Check SAFER before booking.");
    if (allowed !== "Y") warnings.push(allowed ? "" : "FMCSA did not confirm they are allowed to operate. Check SAFER.");
    return {
      ok: true,
      saferUrl,
      legalName: s("legalName"),
      dbaName: s("dbaName"),
      dotNumber: s("dotNumber"),
      allowedToOperate: allowed == null ? null : allowed === "Y",
      brokerAuthority: broker ? (AUTH[broker] ?? broker) : null,
      outOfServiceDate: oos,
      warnings: warnings.filter(Boolean),
    };
  } catch {
    return { ok: false, reason: "Couldn't reach FMCSA. Try again or check SAFER.", saferUrl };
  }
}
