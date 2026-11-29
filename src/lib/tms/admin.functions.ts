import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertOwner(context: { supabase: any; userId: string }) {
  const { data, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "owner",
  });
  if (error || !data) throw new Error("Only the business owner can manage driver logins.");
}

export const listDriverAccounts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertOwner(context as never);
    const { data: members, error } = await context.supabase
      .from("org_members")
      .select("user_id, employee_id, employee_name, created_at")
      .eq("owner_id", context.userId)
      .neq("user_id", context.userId);
    if (error) throw new Error(error.message);

    const ids = (members ?? []).map((m: { user_id: string }) => m.user_id);
    let emails: Record<string, string> = {};
    if (ids.length) {
      const { data: profiles } = await context.supabase
        .from("profiles")
        .select("id, email")
        .in("id", ids);
      emails = Object.fromEntries(
        (profiles ?? []).map((p: { id: string; email: string | null }) => [p.id, p.email ?? ""]),
      );
    }

    return (members ?? []).map((m: { user_id: string; employee_id: string | null; employee_name: string | null; created_at: string }) => ({
      userId: m.user_id,
      employeeId: m.employee_id,
      employeeName: m.employee_name,
      email: emails[m.user_id] ?? "",
      createdAt: m.created_at,
    }));
  });

export const createDriverAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: {
    email: string;
    password: string;
    employeeId: string;
    employeeName: string;
  }) => {
    const email = input.email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Enter a valid email address.");
    if (input.password.length < 8) throw new Error("Password must be at least 8 characters.");
    if (!input.employeeName.trim()) throw new Error("Pick which driver this login belongs to.");
    return {
      email,
      password: input.password,
      employeeId: input.employeeId.trim(),
      employeeName: input.employeeName.trim(),
    };
  })
  .handler(async ({ data, context }) => {
    await assertOwner(context as never);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.employeeName },
    });
    if (error || !created.user) throw new Error(error?.message ?? "Could not create the login.");

    const userId = created.user.id;
    await supabaseAdmin.from("profiles").upsert({
      id: userId,
      email: data.email,
      full_name: data.employeeName,
    });
    await supabaseAdmin.from("user_roles").upsert(
      { user_id: userId, role: "driver" },
      { onConflict: "user_id,role" },
    );
    await supabaseAdmin.from("org_members").upsert({
      user_id: userId,
      owner_id: context.userId,
      employee_id: data.employeeId,
      employee_name: data.employeeName,
    });

    return { userId, email: data.email };
  });

export const setDriverPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string; password: string }) => {
    if (input.password.length < 8) throw new Error("Password must be at least 8 characters.");
    return input;
  })
  .handler(async ({ data, context }) => {
    await assertOwner(context as never);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: member } = await supabaseAdmin
      .from("org_members")
      .select("user_id")
      .eq("user_id", data.userId)
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!member) throw new Error("That login does not belong to your business.");

    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      password: data.password,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const removeDriverAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userId: string }) => input)
  .handler(async ({ data, context }) => {
    await assertOwner(context as never);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: member } = await supabaseAdmin
      .from("org_members")
      .select("user_id")
      .eq("user_id", data.userId)
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!member) throw new Error("That login does not belong to your business.");

    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
