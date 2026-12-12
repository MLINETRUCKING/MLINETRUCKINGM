import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { PageTitle } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CompanyForm } from "@/features/billing/components/CompanyForm";
import { ROLE_LABEL, ROLES, type Role } from "@/features/auth/roles";
import { createUserFn, listUsersFn, resetPasswordFn, updateUserFn } from "@/features/users/users.functions";

const usersQuery = () => queryOptions({ queryKey: ["users"], queryFn: () => listUsersFn(), staleTime: 30_000 });

export const Route = createFileRoute("/_app/settings")({
  beforeLoad: ({ context }) => {
    if (context.user.role !== "OWNER") throw redirect({ to: "/" });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(usersQuery()),
  component: Settings,
});

const inputCls = "w-full rounded-[10px] border-0 bg-card px-3 py-2 text-[14px] outline-none focus:ring-2 focus:ring-ring";
type Data = Awaited<ReturnType<typeof listUsersFn>>;
type User = Data["users"][number];

function Settings() {
  const { data } = useSuspenseQuery(usersQuery());
  const { user: me } = Route.useRouteContext();
  const [editing, setEditing] = useState<User | "new" | null>(null);
  const [secret, setSecret] = useState<{ email: string; password: string } | null>(null);
  return (
    <>
      <PageTitle
        title="Settings"
        note="Logins for your office, accountant and drivers. Each new login gets a temporary password to pass on."
        action={
          <Button onClick={() => setEditing("new")} className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
            New login <Plus className="size-4" />
          </Button>
        }
      />
      <div className="overflow-x-auto rounded-[16px] bg-card p-2">
        <table className="w-full text-[13px]">
          <thead>
            <tr>
              {["Name", "Email", "Role", "Driver profile", "Status", "Since"].map((h) => (
                <th key={h} className="label px-4 py-3 text-left font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.users.map((u) => (
              <tr key={u.id} onClick={() => setEditing(u)} className="cursor-pointer border-t border-border/70 hover:bg-accent/60">
                <td className="px-4 py-3">{u.name}</td>
                <td className="px-4 py-3">{u.email}</td>
                <td className="px-4 py-3">{ROLE_LABEL[u.role as Role]}</td>
                <td className="px-4 py-3">{data.drivers.find((d) => d.id === u.driverId)?.name ?? "—"}</td>
                <td className="px-4 py-3">{u.active ? "Active" : <span className="text-destructive">Disabled</span>}</td>
                <td className="px-4 py-3 tabular-nums">{u.createdAt}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="rounded-[16px] border-0 bg-background sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="display text-[28px]">{editing === "new" ? "New login" : "Edit login"}</DialogTitle>
          </DialogHeader>
          {editing !== null ? (
            <UserForm
              user={editing === "new" ? null : editing}
              me={me.id}
              drivers={data.drivers}
              onSecret={setSecret}
              onDone={() => setEditing(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      <Dialog open={secret !== null} onOpenChange={(o) => !o && setSecret(null)}>
        <DialogContent className="rounded-[16px] border-0 bg-background sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="display text-[28px]">Temporary password</DialogTitle>
          </DialogHeader>
          <p className="text-[13px] text-muted-foreground">Give this to {secret?.email}. It's shown only once.</p>
          <p className="rounded-[10px] bg-primary px-4 py-3 font-mono text-[18px] text-primary-foreground select-all">{secret?.password}</p>
        </DialogContent>
      </Dialog>
      <CompanyForm />
    </>
  );
}

function UserForm({
  user,
  me,
  drivers,
  onSecret,
  onDone,
}: {
  user: User | null;
  me: string;
  drivers: Data["drivers"];
  onSecret: (s: { email: string; password: string }) => void;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const [v, setV] = useState({ name: user?.name ?? "", email: user?.email ?? "", role: (user?.role ?? "DRIVER") as Role, active: user?.active ?? true, driverId: user?.driverId ?? "" });
  const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong");
  const done = async () => {
    await qc.invalidateQueries({ queryKey: ["users"] });
    await qc.invalidateQueries({ queryKey: ["records"] });
    onDone();
  };
  const save = useMutation({
    mutationFn: async () => {
      if (user) {
        await updateUserFn({ data: { id: user.id, role: v.role, active: v.active, driverId: v.driverId || null } });
        return null;
      }
      return createUserFn({ data: { name: v.name, email: v.email, role: v.role, driverId: v.driverId || null } });
    },
    onSuccess: async (r) => {
      if (r) onSecret({ email: v.email, password: r.password });
      toast.success("Saved");
      await done();
    },
    onError: fail,
  });
  const reset = useMutation({
    mutationFn: () => resetPasswordFn({ data: { id: user!.id } }),
    onSuccess: async (r) => {
      onSecret({ email: user!.email, password: r.password });
      await done();
    },
    onError: fail,
  });
  const freeDrivers = drivers.filter((d) => !d.linked || d.id === user?.driverId);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      {user ? null : (
        <>
          <label className="block space-y-1">
            <span className="text-[12px] text-muted-foreground">Name *</span>
            <input required className={inputCls} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
          </label>
          <label className="block space-y-1">
            <span className="text-[12px] text-muted-foreground">Email *</span>
            <input required type="email" className={inputCls} value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
          </label>
        </>
      )}
      <label className="block space-y-1">
        <span className="text-[12px] text-muted-foreground">Role</span>
        <select className={inputCls} value={v.role} disabled={user?.id === me} onChange={(e) => setV({ ...v, role: e.target.value as Role })}>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </select>
      </label>
      {v.role === "DRIVER" ? (
        <label className="block space-y-1">
          <span className="text-[12px] text-muted-foreground">Driver profile (they'll see only this driver's loads and pay)</span>
          <select className={inputCls} value={v.driverId} onChange={(e) => setV({ ...v, driverId: e.target.value })}>
            <option value="">—</option>
            {freeDrivers.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {user && user.id !== me ? (
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} /> Login is active
        </label>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        {user ? (
          <Button type="button" variant="ghost" onClick={() => reset.mutate()} disabled={reset.isPending}>
            Reset password
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" disabled={save.isPending} className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
          {save.isPending ? "Saving…" : user ? "Save" : "Create login"}
        </Button>
      </div>
    </form>
  );
}
