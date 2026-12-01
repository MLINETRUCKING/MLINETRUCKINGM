/**
 * Exercises the server data layer against a database holding the migrated data.
 * Usage: DATABASE_URL=postgres://… bun scripts/verify-data-layer.ts <ownerUserId>
 * Never run against production: it writes and deletes test records.
 */
process.env.PRISMA_LOG_QUERIES = "1";
import { resolveAccess } from "@/features/auth/server/membership";
import {
  assignDocumentNumber,
  deleteRecord,
  loadWorkspace,
  replaceRecords,
  saveRecord,
} from "@/features/workspace/server/workspace.service";
import { db } from "@/lib/db.server";

const ownerId = process.argv[2];
let failures = 0;
const check = (name: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
};

const owner = await resolveAccess(ownerId, null);
check("owner resolves", owner?.role === "owner");
const ws = await loadWorkspace(owner!);

// Compare with the legacy JSON, field by field, for every kind present.
const legacy = await db().$queryRaw<{ kind: string; row_id: string; data: Record<string, unknown> }[]>`
  SELECT kind, row_id, data FROM public.records WHERE owner_id = ${ownerId}::uuid`;
// Known, pre-existing dangling reference: load L-1001 pointed at truck "T-002", which never existed.
const KNOWN = new Set(["loads/L-1001.truckId"]);
const canon = (v: unknown): unknown => {
  if (v === "" || v === null || v === undefined) return undefined;
  if (typeof v === "string") return v.trim() || undefined;
  if (Array.isArray(v)) return v.map(canon);
  if (typeof v === "object") return Object.fromEntries(Object.entries(v as object).sort().map(([k, x]) => [k, canon(x)]));
  return v;
};
const sameValue = (a: unknown, b: unknown) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
let mismatches: string[] = [];
for (const r of legacy) {
  if (r.kind === "settings") {
    for (const [k, v] of Object.entries(r.data)) {
      const got = (ws.settings as unknown as Record<string, unknown>)[k];
      if (!sameValue(got, v)) mismatches.push(`settings.${k}: ${JSON.stringify(v)} → ${JSON.stringify(got)}`);
    }
    continue;
  }
  const rows = (ws as unknown as Record<string, { id: string }[]>)[r.kind] ?? [];
  const row = rows.find((x) => x.id === r.row_id) as Record<string, unknown> | undefined;
  if (!row) { mismatches.push(`${r.kind}/${r.row_id} missing`); continue; }
  for (const [k, v] of Object.entries(r.data)) {
    if (KNOWN.has(`${r.kind}/${r.row_id}.${k}`)) continue;
    const got = row[k];
    if (!sameValue(got, v)) mismatches.push(`${r.kind}/${r.row_id}.${k}: ${JSON.stringify(v)} → ${JSON.stringify(got)}`);
  }
}
check("every legacy field round-trips", mismatches.length === 0, mismatches.join("; "));

// No N+1: the number of SQL statements must not grow with the number of rows.
let queries = 0;
const prisma = db() as unknown as { $on?: (e: string, cb: () => void) => void };
prisma.$on?.("query", () => { queries++; });
await loadWorkspace(owner!);
const small = queries;
const extra = Array.from({ length: 40 }, (_, i) => ({ ...ws.loads[1], id: `L-TMP${i}`, stops: ["A", "B"], invoiceNumber: undefined }));
for (const l of extra) await saveRecord(owner!, "loads", l);
queries = 0;
const bigger = await loadWorkspace(owner!);
check("query count doesn't grow with rows (no N+1)", small > 0 && queries === small && bigger.loads.length === ws.loads.length + 40, `${small} queries for ${ws.loads.length} loads, ${queries} for ${bigger.loads.length}`);
for (const l of extra) await deleteRecord(owner!, "loads", l.id);

// Driver isolation: link a driver login to E-1 (james) and check what they see.
const driverUser = "11111111-1111-4111-8111-111111111111";
await db().user.upsert({
  where: { id: driverUser },
  create: { id: driverUser, email: "driver-check@example.invalid", name: "Driver check" },
  update: {},
});
const james = await db().employee.findFirst({ where: { organizationId: owner!.organizationId, ref: "E-1" } });
await db().member.upsert({
  where: { userId: driverUser },
  create: { userId: driverUser, organizationId: owner!.organizationId, role: "DRIVER", employeeId: james!.id, email: "driver@test" },
  update: {},
});
const driver = (await resolveAccess(driverUser, null))!;
const dws = await loadWorkspace(driver);
check("driver sees only own loads", dws.loads.length > 0 && dws.loads.every((l) => l.driver === "james"), dws.loads.map((l) => l.id).join(","));
check("driver gets no back-office data", !dws.settlements.length && !dws.clients.length && !dws.expenses.length);
check("driver sees only their own employee record, without pay", dws.employees.length === 1 && dws.employees[0].name === "james" && dws.employees[0].payRate === 0 && !dws.employees[0].fixedDeductions?.length);

const own = dws.loads[0];
await saveRecord(driver, "loads", { ...own, status: "In transit", rate: 1 });
const after = (await loadWorkspace(owner!)).loads.find((l) => l.id === own.id)!;
check("driver can update status of own load", after.status === "In transit");
check("driver cannot change the rate", after.rate === own.rate, `rate ${after.rate}`);
const other = ws.loads.find((l) => l.driver !== "james")!;
let blocked = false;
try { await saveRecord(driver, "loads", { ...other, status: "Delivered" }); } catch { blocked = true; }
check("driver cannot update someone else's load", blocked);
blocked = false;
try { await saveRecord(driver, "trucks", ws.trucks[0]); } catch { blocked = true; }
check("driver cannot edit trucks", blocked);
await saveRecord(owner!, "loads", { ...after, status: own.status });

// Invoice numbers: 10 concurrent requests for the same load → one number; distinct loads → distinct numbers.
const target = ws.loads[0].id;
await db().load.update({ where: { organizationId_ref: { organizationId: owner!.organizationId, ref: target } }, data: { invoiceNumber: null } });
const same = await Promise.all(Array.from({ length: 10 }, () => assignDocumentNumber(owner!, target, "invoice")));
check("same load always gets one invoice number", new Set(same).size === 1, same[0]);
const others = ws.loads.slice(1, 4).map((l) => l.id);
await db().load.updateMany({ where: { organizationId: owner!.organizationId, ref: { in: others } }, data: { invoiceNumber: null } });
const distinct = await Promise.all(others.map((id) => assignDocumentNumber(owner!, id, "invoice")));
check("different loads get different numbers", new Set([...distinct, same[0]]).size === 4, distinct.join(","));

// Atomicity: a settlement that fails validation midway leaves nothing behind.
const before = await db().settlement.count();
let failed = false;
try {
  await replaceRecords(owner!, "settlements", [
    ...ws.settlements,
    { id: "S-NEW", employeeId: "E-1", driverName: "james", periodStart: "2026-11-01", periodEnd: "2026-11-07", weeks: 1, loadIds: [], deductions: [], status: "Open", createdAt: "2026-11-08" },
    { id: "", driverName: "broken" },
  ]);
} catch { failed = true; }
check("failed import rolls back completely", failed && (await db().settlement.count()) === before);

// Name-based references are now real links: renaming a driver keeps their loads.
const e6 = ws.employees.find((e) => e.id === "E-6")!;
await saveRecord(owner!, "employees", { ...e6, name: "Money Mike Jr" });
const renamed = (await loadWorkspace(owner!)).loads.filter((l) => l.driver === "Money Mike Jr").length;
check("renaming a driver keeps their loads", renamed === ws.loads.filter((l) => l.driver === "MONEY MIKE").length, `${renamed} loads`);
await saveRecord(owner!, "employees", e6);

// Deleting a driver with loads is refused (history would break).
let refused = false;
try { await deleteRecord(owner!, "employees", "E-6"); } catch { refused = true; }
check("can't delete a driver who has loads", refused);

// A brand-new load with a new client creates the client once.
await saveRecord(owner!, "loads", { ...ws.loads[0], id: "L-9999", client: "Brand New Shipper", invoiceNumber: undefined });
await saveRecord(owner!, "loads", { ...ws.loads[0], id: "L-9998", client: "brand new shipper ", invoiceNumber: undefined });
const shippers = await db().client.count({ where: { organizationId: owner!.organizationId, name: { equals: "Brand New Shipper", mode: "insensitive" } } });
check("new client created once for both loads", shippers === 1);
await deleteRecord(owner!, "loads", "L-9999");
await deleteRecord(owner!, "loads", "L-9998");

await db().user.delete({ where: { id: driverUser } }); // cascades to the membership
await db().$disconnect();
console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
