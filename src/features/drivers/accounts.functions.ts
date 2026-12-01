import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { db } from "@/lib/db.server";

import { requireOwner } from "../auth/access.middleware";

/**
 * Driver logins (owner only). A login is a Better Auth user + password account +
 * membership linking it to the driver's employee record — all written in one transaction.
 */

const password = z.string().min(8, "Password must be at least 8 characters.").max(128);

async function hashPassword(plain: string) {
  const { auth } = await import("../auth/server/auth");
  const ctx = await auth().$context;
  return ctx.password.hash(plain);
}

export const listDriverAccounts = createServerFn({ method: "GET" })
  .middleware([requireOwner])
  .handler(async ({ context }) => {
    const members = await db().member.findMany({
      where: { organizationId: context.access.organizationId, role: "DRIVER" },
      include: { employee: { select: { ref: true, name: true } }, user: { select: { email: true } } },
      orderBy: { createdAt: "asc" },
    });
    return members.map((m) => ({
      userId: m.userId,
      employeeId: m.employee?.ref ?? null,
      employeeName: m.employee?.name ?? m.displayName,
      email: m.user.email,
      createdAt: m.createdAt.toISOString(),
    }));
  });

export const createDriverAccount = createServerFn({ method: "POST" })
  .middleware([requireOwner])
  .validator(
    z.object({
      email: z.string().trim().toLowerCase().email("Enter a valid email address."),
      password,
      employeeId: z.string().trim().min(1, "Pick which driver this login belongs to.").max(64),
      employeeName: z.string().trim().max(200).default(""),
    }),
  )
  .handler(async ({ data, context }) => {
    const organizationId = context.access.organizationId;
    const hash = await hashPassword(data.password);
    const userId = await db().$transaction(async (tx) => {
      const employee = await tx.employee.findUnique({
        where: { organizationId_ref: { organizationId, ref: data.employeeId } },
        select: { id: true, name: true, member: { select: { userId: true } } },
      });
      if (!employee) throw new Error("Pick which driver this login belongs to.");
      if (employee.member) throw new Error(`${employee.name} already has a login.`);
      if (await tx.user.findUnique({ where: { email: data.email }, select: { id: true } })) {
        throw new Error("That email already has a login.");
      }
      const user = await tx.user.create({
        data: { email: data.email, name: employee.name, emailVerified: true },
        select: { id: true },
      });
      await tx.account.create({
        data: { userId: user.id, accountId: user.id, providerId: "credential", password: hash },
      });
      await tx.member.create({
        data: {
          userId: user.id,
          organizationId,
          role: "DRIVER",
          email: data.email,
          displayName: employee.name,
          employeeId: employee.id,
        },
      });
      return user.id;
    });
    return { userId, email: data.email };
  });

async function assertDriverInBusiness(organizationId: string, userId: string) {
  const member = await db().member.findFirst({
    where: { userId, organizationId, role: "DRIVER" },
    select: { userId: true },
  });
  if (!member) throw new Error("That login does not belong to your business.");
}

/** New password for a driver; signs them out everywhere. */
export const setDriverPassword = createServerFn({ method: "POST" })
  .middleware([requireOwner])
  .validator(z.object({ userId: z.string().uuid(), password }))
  .handler(async ({ data, context }) => {
    await assertDriverInBusiness(context.access.organizationId, data.userId);
    const hash = await hashPassword(data.password);
    await db().$transaction(async (tx) => {
      const updated = await tx.account.updateMany({
        where: { userId: data.userId, providerId: "credential" },
        data: { password: hash },
      });
      if (!updated.count) {
        await tx.account.create({
          data: { userId: data.userId, accountId: data.userId, providerId: "credential", password: hash },
        });
      }
      await tx.session.deleteMany({ where: { userId: data.userId } });
    });
    return { ok: true as const };
  });

/** Deletes the login (sessions, password, membership). The driver's records stay. */
export const removeDriverAccount = createServerFn({ method: "POST" })
  .middleware([requireOwner])
  .validator(z.object({ userId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await assertDriverInBusiness(context.access.organizationId, data.userId);
    await db().user.delete({ where: { id: data.userId } });
    return { ok: true as const };
  });
