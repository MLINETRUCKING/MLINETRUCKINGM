import type { Client as ClientRow } from "@/generated/prisma/client";
import type { Tx } from "@/lib/db.server";
import { num } from "@/lib/num";
import type { Client } from "@/lib/tms/data";

export function clientToUi(c: ClientRow): Client {
  return {
    id: c.ref,
    name: c.name,
    contact: c.contact,
    phone: c.phone,
    email: c.email,
    address: c.address,
    terms: c.terms,
    openBalance: num(c.openBalance),
  };
}

export async function upsertClient(tx: Tx, organizationId: string, c: Client) {
  const data = {
    name: c.name.trim(),
    contact: c.contact ?? "",
    phone: c.phone ?? "",
    email: c.email ?? "",
    address: c.address ?? "",
    terms: c.terms ?? "",
    openBalance: c.openBalance || 0,
  };
  await tx.client.upsert({
    where: { organizationId_ref: { organizationId, ref: c.id } },
    create: { organizationId, ref: c.id, ...data },
    update: data,
  });
}
