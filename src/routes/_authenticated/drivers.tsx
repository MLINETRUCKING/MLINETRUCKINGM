import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useState } from "react";

import { PageHeading, SiteFooter, SiteHeader } from "@/components/tms/Chrome";
import {
  createDriverAccount,
  listDriverAccounts,
  removeDriverAccount,
  setDriverPassword,
} from "@/features/drivers/accounts.functions";
import { useTms } from "@/lib/tms/store";

export const Route = createFileRoute("/_authenticated/drivers")({
  head: () => ({
    meta: [
      { title: "Driver logins — M-LINE LINK OPERATION Dispatch Console" },
      {
        name: "description",
        content:
          "Create and manage username and password logins for M-LINE LINK OPERATION drivers.",
      },
      { property: "og:title", content: "Driver logins — M-LINE LINK OPERATION" },
      {
        property: "og:description",
        content: "Create and manage driver logins for the dispatch console.",
      },
    ],
  }),
  component: DriversPage,
});

interface DriverRow {
  userId: string;
  employeeId: string | null;
  employeeName: string | null;
  email: string;
  createdAt: string;
}

function DriversPage() {
  const { state, isOwner, member } = useTms();
  const list = useServerFn(listDriverAccounts);
  const create = useServerFn(createDriverAccount);
  const setPw = useServerFn(setDriverPassword);
  const del = useServerFn(removeDriverAccount);

  const [rows, setRows] = useState<DriverRow[]>([]);
  const [employeeId, setEmployeeId] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const refresh = useCallback(async () => {
    try {
      setRows((await list()) as DriverRow[]);
    } catch {
      /* not an owner */
    }
  }, [list]);

  useEffect(() => {
    if (isOwner) void refresh();
  }, [isOwner, refresh]);

  if (member && !isOwner) {
    return (
      <>
        <SiteHeader />
        <main className="mx-auto max-w-6xl px-4 py-7">
          <PageHeading title="Driver logins" note="Only the owner can manage logins." />
        </main>
        <SiteFooter />
      </>
    );
  }

  const employee = state.employees.find((e) => e.id === employeeId);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setNote("");
    try {
      if (!employee) throw new Error("Pick a driver from your employee list first.");
      await create({
        data: {
          email,
          password,
          employeeId: employee.id,
          employeeName: employee.name,
        },
      });
      setNote(`Login created for ${employee.name}. Share the email and password with them.`);
      setEmail("");
      setPassword("");
      setEmployeeId("");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create that login.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-7">
        <PageHeading
          title="Driver logins"
          note="Drivers sign in with their email and password. They can see the dispatch board and trucks, and can update only the loads assigned to them."
        />

        <section className="panel mt-5 border border-border bg-card px-4 py-4">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.1em] text-faint">
            Create a login
          </h2>
          {state.employees.length === 0 ? (
            <p className="mt-3 text-[13px] text-muted-foreground">
              Add your drivers on the Employees page first, then create their logins here.
            </p>
          ) : (
            <form onSubmit={submit} className="mt-3 grid gap-3 sm:grid-cols-4">
              <label className="text-[12px] text-muted-foreground">
                Driver
                <select
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  required
                  className="mt-1 w-full rounded-sm border border-input bg-background px-2 py-2 text-[13px] text-foreground"
                >
                  <option value="">Select…</option>
                  {state.employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-[12px] text-muted-foreground">
                Email
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-input bg-background px-2 py-2 text-[13px] text-foreground"
                />
              </label>
              <label className="text-[12px] text-muted-foreground">
                Temporary password
                <input
                  type="text"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-sm border border-input bg-background px-2 py-2 text-[13px] text-foreground"
                />
              </label>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-sm bg-primary px-3 py-2 text-[13px] font-medium text-primary-foreground disabled:opacity-60"
                >
                  {busy ? "Working…" : "Create login"}
                </button>
              </div>
            </form>
          )}
          {error ? <p className="mt-3 text-[12px] text-destructive">{error}</p> : null}
          {note ? <p className="mt-3 text-[12px] text-muted-foreground">{note}</p> : null}
        </section>

        <section className="panel mt-5 border border-border bg-card px-4 py-4">
          <h2 className="text-[13px] font-medium uppercase tracking-[0.1em] text-faint">
            Existing logins
          </h2>
          {rows.length === 0 ? (
            <p className="mt-3 text-[13px] text-muted-foreground">No driver logins yet.</p>
          ) : (
            <table className="mt-3 w-full text-[13px]">
              <thead className="text-left text-[11px] uppercase tracking-[0.1em] text-faint">
                <tr>
                  <th className="py-1.5">Driver</th>
                  <th className="py-1.5">Email</th>
                  <th className="py-1.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.userId} className="border-t border-border">
                    <td className="py-2">{r.employeeName}</td>
                    <td className="py-2 num">{r.email}</td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        className="mr-2 rounded-sm border border-input px-2 py-1 text-[12px] hover:bg-muted"
                        onClick={async () => {
                          const pw = window.prompt(`New password for ${r.employeeName}`);
                          if (!pw) return;
                          try {
                            await setPw({ data: { userId: r.userId, password: pw } });
                            setNote("Password updated.");
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "Could not update.");
                          }
                        }}
                      >
                        Reset password
                      </button>
                      <button
                        type="button"
                        className="rounded-sm border border-input px-2 py-1 text-[12px] text-destructive hover:bg-muted"
                        onClick={async () => {
                          if (!window.confirm(`Remove the login for ${r.employeeName}?`)) return;
                          try {
                            await del({ data: { userId: r.userId } });
                            await refresh();
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "Could not remove.");
                          }
                        }}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
