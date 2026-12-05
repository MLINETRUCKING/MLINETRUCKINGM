import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { useTms } from "@/lib/tms/store";

const OWNER_NAV = [
  { to: "/", label: "Dashboard" },
  { to: "/loads", label: "Dispatch" },
  { to: "/ratecon", label: "Rate cons" },
  { to: "/clients", label: "Clients" },
  { to: "/employees", label: "Employees" },
  { to: "/trucks", label: "Trucks" },
  { to: "/settlements", label: "Settlements" },
  { to: "/expenses", label: "Expenses" },
  { to: "/pnl", label: "Profit & loss" },
  { to: "/ifta", label: "IFTA" },
  { to: "/reports", label: "Reports" },
  { to: "/backup", label: "Backup" },
  { to: "/setup", label: "Setup" },
  { to: "/drivers", label: "Driver logins" },
] as const;

const DRIVER_NAV = [
  { to: "/", label: "Dashboard" },
  { to: "/loads", label: "Dispatch" },
  { to: "/trucks", label: "Trucks" },
] as const;

function useNav() {
  const { isOwner, member } = useTms();
  return isOwner || !member ? OWNER_NAV : DRIVER_NAV;
}

function AccountBlock() {
  const { member } = useTms();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    try {
      window.localStorage.removeItem("blh-tms-v2");
    } catch {
      /* storage blocked */
    }
    navigate({ to: "/auth", replace: true });
  }

  if (!member) return null;
  return (
    <div className="text-[11px] text-faint">
      <p className="truncate text-muted-foreground">{member.email}</p>
      <p className="uppercase tracking-[0.12em]">
        {member.role === "owner" ? "Owner" : "Driver"}
      </p>
      <button
        type="button"
        onClick={signOut}
        className="mt-1.5 rounded-sm border border-input px-2 py-1 text-[11px] text-foreground hover:bg-muted"
      >
        Sign out
      </button>
    </div>
  );
}

function TruckMark() {
  return (
    <span
      aria-hidden
      className="relative flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-sm"
      style={{
        background:
          "repeating-linear-gradient(135deg, var(--primary) 0 6px, #1a1200 6px 12px)",
      }}
    >
      <span className="absolute inset-[3px] rounded-[5px] bg-background" />
      <svg
        className="relative z-10"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
      >
        <path
          d="M2 17V7a1 1 0 0 1 1-1h9v11H2z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M12 10h5l4 4v3h-9z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="6.5" cy="18.5" r="1.7" fill="currentColor" />
        <circle cx="17" cy="18.5" r="1.7" fill="currentColor" />
      </svg>
    </span>
  );
}

function Brand() {
  const { settings } = useTms();
  const BUSINESS = settings.company;
  return (
    <Link to="/" className="flex items-center gap-2.5 text-primary">
      <TruckMark />
      <span className="leading-tight text-foreground">
        <span className="display block text-[19px] tracking-[0.05em]">
          {BUSINESS.name || "Set up your company"}
        </span>
        <span className="block text-[9.5px] uppercase tracking-[0.14em] text-faint">
          Dispatch Console
        </span>
      </span>
    </Link>
  );
}

const linkBase =
  "block rounded-full px-4 py-2 text-[13px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

export function SiteHeader() {
  const { settings } = useTms();
  const NAV = useNav();
  const BUSINESS = settings.company;
  useEffect(() => {
    document.body.setAttribute("data-console-sidebar", "");
    return () => document.body.removeAttribute("data-console-sidebar");
  }, []);

  return (
    <>
      {/* desktop sidebar */}
      <aside
        aria-label="Console"
        className="no-print fixed inset-y-3 left-3 z-30 hidden w-[224px] flex-col rounded-[20px] border border-border bg-card px-0 py-[18px] shadow-[0_1px_2px_rgba(0,0,0,0.04)] lg:flex"
      >
        <div className="mb-3.5 border-b border-border px-[18px] pb-5">
          <Brand />
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5">
          <ul className="space-y-0.5">
            {NAV.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  activeOptions={{ exact: item.to === "/" }}
                  activeProps={{
                    className:
                      "bg-primary !text-primary-foreground font-medium hover:bg-primary",
                  }}
                  className={linkBase}
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-3 space-y-2 border-t border-border px-[18px] pt-3 text-[11px] text-faint">
          <ThemeToggle />
          <AccountBlock />
          {BUSINESS.dot ? (
            <span className="num block text-muted-foreground">{BUSINESS.dot}</span>
          ) : null}
          {BUSINESS.mc ? <span className="num block">{BUSINESS.mc}</span> : null}
        </div>
      </aside>

      {/* compact top bar for narrow screens */}
      <header className="no-print border-b border-border bg-card lg:hidden">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
          <Brand />
          <nav aria-label="Primary" className="w-full">
            <ul className="flex flex-wrap items-center gap-1">
              {NAV.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    activeOptions={{ exact: item.to === "/" }}
                    activeProps={{
                      className: "bg-accent text-foreground font-medium",
                    }}
                    inactiveProps={{ className: "text-muted-foreground" }}
                    className="inline-block rounded-sm border border-border px-2.5 py-1.5 text-[12px] hover:bg-accent hover:text-foreground"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="w-full">
            <AccountBlock />
          </div>
        </div>
      </header>
    </>
  );
}

export function SiteFooter() {
  const { settings } = useTms();
  const BUSINESS = settings.company;
  return (
    <footer className="no-print mt-10 border-t border-border bg-card">
      <div className="mx-auto grid max-w-6xl gap-4 px-4 py-6 text-[12px] text-muted-foreground sm:grid-cols-3">
        <div>
          <p className="font-medium text-foreground">{BUSINESS.name}</p>
          {BUSINESS.address ? <p>{BUSINESS.address}</p> : null}
          {BUSINESS.phone || BUSINESS.email ? (
            <p>{[BUSINESS.phone, BUSINESS.email].filter(Boolean).join(" · ")}</p>
          ) : null}
        </div>
        <div className="num">
          {BUSINESS.dot ? <p>{BUSINESS.dot}</p> : null}
          {BUSINESS.mc ? <p>{BUSINESS.mc}</p> : null}
          {BUSINESS.ein ? <p>EIN {BUSINESS.ein}</p> : null}
        </div>
        <div>
          <p>Based in Columbus, OH — Serving the Midwest (400–700 mile radius)</p>
          <p className="mt-1 text-faint">Internal use only. Not for distribution.</p>
        </div>
      </div>
    </footer>
  );
}

export function PageHeading({
  title,
  note,
  action,
}: {
  title: string;
  note?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="display text-[40px] leading-none">{title}</h1>
        {note ? <p className="mt-2 text-[13px] text-muted-foreground">{note}</p> : null}
      </div>
      {action}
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
      className="rounded-full border border-input px-3 py-1 text-[11px] text-foreground hover:bg-muted"
    >
      {dark ? "Light mode" : "Dark mode"}
    </button>
  );
}
