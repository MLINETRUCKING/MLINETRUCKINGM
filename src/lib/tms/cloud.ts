import { supabase } from "@/integrations/supabase/client";

import type { TmsState } from "./store";

export type Kind = Exclude<keyof TmsState, "settings">;

export interface Membership {
  userId: string;
  ownerId: string | null;
  role: "owner" | "driver" | null;
  employeeId: string | null;
  employeeName: string | null;
  email: string | null;
}

/** Who is signed in, which business they belong to, and what they may do. */
export async function fetchMembership(): Promise<Membership | null> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return null;

  const [{ data: member }, { data: roles }] = await Promise.all([
    supabase
      .from("org_members")
      .select("owner_id, employee_id, employee_name")
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", user.id),
  ]);

  const role =
    roles?.some((r) => r.role === "owner")
      ? ("owner" as const)
      : roles?.some((r) => r.role === "driver")
        ? ("driver" as const)
        : null;

  return {
    userId: user.id,
    ownerId: member?.owner_id ?? null,
    role,
    employeeId: member?.employee_id ?? null,
    employeeName: member?.employee_name ?? null,
    email: user.email ?? null,
  };
}

/** All records the signed-in account is allowed to read, grouped by kind. */
export async function fetchRecords(ownerId: string) {
  const { data, error } = await supabase
    .from("records")
    .select("kind, row_id, data")
    .eq("owner_id", ownerId);
  if (error) throw error;

  const out: Record<string, unknown[]> = {};
  let settings: unknown = null;
  for (const r of data ?? []) {
    if (r.kind === "settings") {
      settings = r.data;
      continue;
    }
    (out[r.kind] ??= []).push(r.data);
  }
  return { groups: out, settings };
}

export async function pushRow(ownerId: string, kind: string, row: { id: string }) {
  const { error } = await supabase
    .from("records")
    .upsert(
      { owner_id: ownerId, kind, row_id: row.id, data: row as never, updated_at: new Date().toISOString() },
      { onConflict: "owner_id,kind,row_id" },
    );
  if (error) console.error("cloud save failed", error);
}

export async function pushRows(ownerId: string, kind: string, rows: { id: string }[]) {
  if (!rows.length) return;
  const stamp = new Date().toISOString();
  const { error } = await supabase.from("records").upsert(
    rows.map((row) => ({
      owner_id: ownerId,
      kind,
      row_id: row.id,
      data: row as never,
      updated_at: stamp,
    })),
    { onConflict: "owner_id,kind,row_id" },
  );
  if (error) console.error("cloud save failed", error);
}

export async function deleteRow(ownerId: string, kind: string, id: string) {
  const { error } = await supabase
    .from("records")
    .delete()
    .eq("owner_id", ownerId)
    .eq("kind", kind)
    .eq("row_id", id);
  if (error) console.error("cloud delete failed", error);
}

export async function deleteKind(ownerId: string, kind: string) {
  const { error } = await supabase
    .from("records")
    .delete()
    .eq("owner_id", ownerId)
    .eq("kind", kind);
  if (error) console.error("cloud delete failed", error);
}

export async function pushSettings(ownerId: string, settings: unknown) {
  const { error } = await supabase.from("records").upsert(
    {
      owner_id: ownerId,
      kind: "settings",
      row_id: "default",
      data: settings as never,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "owner_id,kind,row_id" },
  );
  if (error) console.error("cloud save failed", error);
}
