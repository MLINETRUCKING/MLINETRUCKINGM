import type { Tx } from "@/lib/db.server";
import { normName } from "@/lib/num";

/**
 * Resolves the UI's references (driver by name, truck/load/employee by ref, client by
 * name) to row ids. Each table is loaded at most once per request (no N+1), and
 * clients typed on a load that don't exist yet are created on the fly.
 */
export class Lookups {
  private employeesByName?: Map<string, string>;
  private employeesByRef?: Map<string, string>;
  private trucksByRef?: Map<string, string>;
  private loadsByRef?: Map<string, string>;
  private clientsByName?: Map<string, string>;
  private clientRefs?: Set<string>;

  constructor(
    private readonly tx: Tx,
    private readonly organizationId: string,
  ) {}

  private async loadEmployees() {
    if (this.employeesByName) return;
    const rows = await this.tx.employee.findMany({
      where: { organizationId: this.organizationId },
      select: { id: true, ref: true, name: true },
      orderBy: { ref: "asc" },
    });
    this.employeesByName = new Map();
    this.employeesByRef = new Map();
    for (const r of rows) {
      if (!this.employeesByName.has(normName(r.name))) this.employeesByName.set(normName(r.name), r.id);
      this.employeesByRef.set(r.ref, r.id);
    }
  }

  async employeeIdByName(name: string | null | undefined) {
    if (!normName(name)) return null;
    await this.loadEmployees();
    return this.employeesByName!.get(normName(name)) ?? null;
  }

  async employeeIdByRef(ref: string | null | undefined) {
    if (!ref) return null;
    await this.loadEmployees();
    return this.employeesByRef!.get(ref) ?? null;
  }

  async truckIdByRef(ref: string | null | undefined) {
    if (!ref) return null;
    if (!this.trucksByRef) {
      const rows = await this.tx.truck.findMany({
        where: { organizationId: this.organizationId },
        select: { id: true, ref: true },
      });
      this.trucksByRef = new Map(rows.map((r) => [r.ref, r.id]));
    }
    return this.trucksByRef.get(ref) ?? null;
  }

  async loadIdsByRefs(refs: string[]) {
    if (!this.loadsByRef) {
      const rows = await this.tx.load.findMany({
        where: { organizationId: this.organizationId },
        select: { id: true, ref: true },
      });
      this.loadsByRef = new Map(rows.map((r) => [r.ref, r.id]));
    }
    return refs.map((ref) => this.loadsByRef!.get(ref)).filter((id): id is string => !!id);
  }

  async loadIdByRef(ref: string | null | undefined) {
    if (!ref) return null;
    return (await this.loadIdsByRefs([ref]))[0] ?? null;
  }

  /** Find a client by name, creating it if this is the first load for that customer. */
  async clientIdForName(name: string | null | undefined) {
    const key = normName(name);
    if (!key) return null;
    if (!this.clientsByName) {
      const rows = await this.tx.client.findMany({
        where: { organizationId: this.organizationId },
        select: { id: true, ref: true, name: true },
        orderBy: { createdAt: "asc" },
      });
      this.clientsByName = new Map();
      this.clientRefs = new Set(rows.map((r) => r.ref));
      for (const r of rows) if (!this.clientsByName.has(normName(r.name))) this.clientsByName.set(normName(r.name), r.id);
    }
    const existing = this.clientsByName.get(key);
    if (existing) return existing;
    let n = 1001;
    while (this.clientRefs!.has(`C-${n}`)) n++;
    const created = await this.tx.client.create({
      data: { organizationId: this.organizationId, ref: `C-${n}`, name: name!.trim() },
      select: { id: true, ref: true },
    });
    this.clientsByName.set(key, created.id);
    this.clientRefs!.add(created.ref);
    return created.id;
  }

  /** Call after creating/renaming employees, trucks or loads in the same request. */
  invalidate() {
    this.employeesByName = this.employeesByRef = undefined;
    this.trucksByRef = this.loadsByRef = undefined;
  }
}
