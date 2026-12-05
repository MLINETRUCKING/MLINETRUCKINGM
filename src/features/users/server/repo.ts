import { randomBytes, randomUUID } from "node:crypto";

import { hashPassword } from "better-auth/crypto";

import { db } from "@/lib/db.server";
import type { Role } from "@/features/auth/roles";

/** Readable temporary password, shown to the owner once. */
function tempPassword() {
  return randomBytes(9).toString("base64url");
}

export async function list() {
  const [users, drivers] = await Promise.all([
    db().user.findMany({ select: { id: true, name: true, email: true, role: true, active: true, createdAt: true }, orderBy: [{ role: "asc" }, { name: "asc" }] }),
    db().driver.findMany({ select: { id: true, name: true, userId: true }, orderBy: { name: "asc" } }),
  ]);
  return {
    users: users.map((u) => ({ ...u, createdAt: u.createdAt.toISOString().slice(0, 10), driverId: drivers.find((d) => d.userId === u.id)?.id ?? null })),
    drivers: drivers.map((d) => ({ id: d.id, name: d.name, linked: d.userId != null })),
  };
}

export async function create(input: { name: string; email: string; role: Role; driverId?: string | null }) {
  const email = input.email.trim().toLowerCase();
  if (await db().user.findUnique({ where: { email } })) throw new Error("A login with that email already exists.");
  const password = tempPassword();
  const hash = await hashPassword(password);
  await db().$transaction(async (tx) => {
    const id = randomUUID();
    await tx.user.create({ data: { id, name: input.name, email, role: input.role, emailVerified: true } });
    await tx.account.create({ data: { id: randomUUID(), accountId: id, providerId: "credential", userId: id, password: hash } });
    if (input.role === "DRIVER" && input.driverId) await tx.driver.update({ where: { id: input.driverId }, data: { userId: id } });
  });
  return { password };
}

export async function update(actorId: string, input: { id: string; role: Role; active: boolean; driverId?: string | null }) {
  if (input.id === actorId && (input.role !== "OWNER" || !input.active)) throw new Error("You can't remove your own owner access.");
  await db().$transaction(async (tx) => {
    await tx.user.update({ where: { id: input.id }, data: { role: input.role, active: input.active } });
    await tx.driver.updateMany({ where: { userId: input.id }, data: { userId: null } });
    if (input.role === "DRIVER" && input.driverId) await tx.driver.update({ where: { id: input.driverId }, data: { userId: input.id } });
    // Signed-out immediately when deactivated.
    if (!input.active) await tx.session.deleteMany({ where: { userId: input.id } });
  });
}

export async function resetPassword(id: string) {
  const password = tempPassword();
  const hash = await hashPassword(password);
  await db().$transaction(async (tx) => {
    const n = await tx.account.updateMany({ where: { userId: id, providerId: "credential" }, data: { password: hash } });
    if (n.count === 0) throw new Error("That login has no password to reset.");
    await tx.session.deleteMany({ where: { userId: id } });
  });
  return { password };
}
