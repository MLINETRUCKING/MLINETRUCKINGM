import { Link, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";

import { authClient } from "@/features/auth/auth-client";
import { canSee, ROLE_LABEL, SECTIONS } from "@/features/auth/roles";
import type { SessionUser } from "@/features/auth/session.functions";

const linkBase =
  "block rounded-full px-4 py-2 text-[13px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

export function AppShell({ user, children }: { user: SessionUser; children: ReactNode }) {
  const nav = SECTIONS.filter((s) => canSee(user.role, s));
  return (
    <div className="min-h-screen lg:pl-[248px]">
      <aside className="fixed inset-y-3 left-3 z-30 hidden w-[224px] flex-col rounded-[20px] border border-border bg-card py-5 lg:flex">
        <Link to="/" className="px-5 pb-5">
          <span className="block text-[18px] font-light tracking-tight">M-Line</span>
          <span className="label">Link Operation</span>
        </Link>
        <nav className="flex-1 overflow-y-auto px-2.5">
          <ul className="space-y-0.5">
            {nav.map((s) => (
              <li key={s.to}>
                <Link
                  to={s.to}
                  activeOptions={{ exact: s.to === "/" }}
                  activeProps={{ className: "bg-primary !text-primary-foreground font-medium hover:bg-primary" }}
                  className={linkBase}
                >
                  {s.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <Account user={user} />
      </aside>

      <header className="border-b border-border bg-card px-4 py-3 lg:hidden">
        <div className="flex items-center justify-between">
          <span className="text-[16px] font-light">M-Line</span>
          <Account user={user} compact />
        </div>
        <nav className="mt-3 flex gap-1 overflow-x-auto">
          {nav.map((s) => (
            <Link
              key={s.to}
              to={s.to}
              activeOptions={{ exact: s.to === "/" }}
              activeProps={{ className: "bg-primary !text-primary-foreground" }}
              className="shrink-0 rounded-full px-3 py-1.5 text-[12px] text-muted-foreground"
            >
              {s.label}
            </Link>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 lg:px-8">{children}</main>
    </div>
  );
}

function Account({ user, compact }: { user: SessionUser; compact?: boolean }) {
  const router = useRouter();
  const qc = useQueryClient();
  async function signOut() {
    await authClient.signOut();
    qc.removeQueries({ queryKey: ["session"] });
    await router.navigate({ to: "/auth" });
  }
  return (
    <div className={compact ? "flex items-center gap-2" : "mt-3 space-y-2 border-t border-border px-5 pt-4"}>
      {compact ? null : (
        <div className="text-[11px]">
          <p className="truncate text-foreground">{user.name || user.email}</p>
          <p className="label mt-0.5">{ROLE_LABEL[user.role]}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        <ThemeToggle />
        <button type="button" onClick={signOut} className="rounded-full border border-input px-3 py-1 text-[11px] hover:bg-muted">
          Sign out
        </button>
      </div>
    </div>
  );
}

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  return (
    <button
      type="button"
      onClick={() => {
        const next = !dark;
        document.documentElement.classList.toggle("dark", next);
        try {
          localStorage.setItem("theme", next ? "dark" : "light");
        } catch {}
        setDark(next);
      }}
      className="rounded-full border border-input px-3 py-1 text-[11px] hover:bg-muted"
    >
      {dark ? "Light" : "Dark"}
    </button>
  );
}

export function PageTitle({ title, note, action }: { title: string; note?: string; action?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="display text-[44px] leading-none">{title}</h1>
        {note ? <p className="mt-3 text-[13px] text-muted-foreground">{note}</p> : null}
      </div>
      {action}
    </div>
  );
}
