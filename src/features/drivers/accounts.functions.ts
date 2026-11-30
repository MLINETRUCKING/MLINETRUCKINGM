import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { db } from "@/lib/db.server";

import { requireOwner } from "../auth/access.middleware";

/**
 * Driver logins. Sign-in itself is still Supabase Auth (until the Better Auth phase);
 * which business a login belongs to — and as which driver — lives in tms.members.
 */

export const listDriverAccounts = createServerFn({ method: "GET" })
  .middleware([requireOwner])
  .handler(async ({ context }) => {
    const members = await db().member.findMany({
      where: { organizationId: context.access.organizationId, role: "DRIVER" },
      include: { employee: { select: { ref: true, name: true } } },
      orderBy: { createdAt: "asc" },
    });
    return members.map((m) => ({
      userId: m.userId,
      employeeId: m.employee?.ref ?? null,
      employeeName: m.employee?.name ?? m.displayName,
      email: m.email ?? "",
      createdAt: m.createdAt.toISOString(),
    }));
  });

export const createDriverAccount = createServerFn({ method: "POST" })
  .middleware([requireOwner])
  .validator(
    z.object({
      email: z.string().trim().toLowerCase().email("Enter a valid email address."),
      password: z.string().min(8, "Password must be at least 8 characters.").max(200),
      employeeId: z.string().trim().min(1, "Pick which driver this login belongs to.").max(64),
      employeeName: z.string().trim().max(200).default(""),
    }),
  )
  .handler(async ({ data, context }) => {
    const organizationId = context.access.organizationId;
    const prisma = db();
    const employee = await prisma.employee.findUnique({
      where: { organizationId_ref: { organizationId, ref: data.employeeId } },
      select: { id: true, name: true, member: { select: { userId: true } } },
    });
    if (!employee) throw new Error("Pick which driver this login belongs to.");
    if (employee.member) throw new Error(`${employee.name} already has a login.`);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: employee.name },
    });
    if (error || !created.user) throw new Error(error?.message ?? "Could not create the login.");

    try {
      await prisma.member.create({
        data: {
          userId: created.user.id,
          organizationId,
          role: "DRIVER",
          email: data.email,
          displayName: employee.name,
          employeeId: employee.id,
        },
      });
    } catch (err) {
      // Keep auth and app data consistent: undo the login if we couldn't record its access.
      await supabaseAdmin.auth.admin.deleteUser(created.user.id);
      throw err;
    }
    return { userId: created.user.id, email: data.email };
  });

async function assertDriverInBusiness(organizationId: string, userId: string) {
  const member = await db().member.findFirst({
    where: { userId, organizationId, role: "DRIVER" },
    select: { userId: true },
  });
  if (!member) throw new Error("That login does not belong to your business.");
}

export const setDriverPassword = createServerFn({ method: "POST" })
  .middleware([requireOwner])
  .validator(z.object({ userId: z.string().uuid(), password: z.string().min(8, "Password must be at least 8 characters.").max(200) }))
  .handler(async ({ data, context }) => {
    await assertDriverInBusiness(context.access.organizationId, data.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, { password: data.password });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const removeDriverAccount = createServerFn({ method: "POST" })
  .middleware([requireOwner])
  .validator(z.object({ userId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await assertDriverInBusiness(context.access.organizationId, data.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throw new Error(error.message);
    await db().member.delete({ where: { userId: data.userId } });
    return { ok: true as const };
  });
