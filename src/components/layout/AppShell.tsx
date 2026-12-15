import { Link, useRouter, useRouterState } from "@tanstack/react-router";

import { Drawer, DrawerContent, DrawerTitle } from "@/components/ui/drawer";
import { useQueryClient } from "@tanstack/react-query";
import { BadgeDollarSign,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  PieChart,
  Receipt,
  Settings,
  ShieldCheck,
  Sun,
  Truck,
  Users,
  Wallet,
  CalendarDays,
  Fuel,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { authClient } from "@/features/auth/auth-client";
import { ChangePassword } from "@/features/auth/components/ChangePassword";
import { canSee, ROLE_LABEL, SECTIONS } from "@/features/auth/roles";
import type { SessionUser } from "@/features/auth/session.functions";

const ICONS: Record<string, LucideIcon> = {
  "/": LayoutGrid,
  "/drivers": Users,
  "/fleet": Truck,
  "/compliance": ShieldCheck,
  "/loads": Package,
  "/dispatch": CalendarDays,
  "/billing": BadgeDollarSign,
  "/settlements": Receipt,
  "/money": Wallet,
  "/ifta": Fuel,
  "/reports": PieChart,
  "/settings": Settings,
};

/** Shell: one navigation, the icon rail on the left (desktop) or a menu drawer (phones). */
export function AppShell({ user, children }: { user: SessionUser; children: ReactNode }) {
  const nav = SECTIONS.filter((s) => canSee(user.role, s));
  const [open, setOpen] = useState(true);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      setOpen(localStorage.getItem("nav:open") !== "false");
    } catch {}
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem("nav:open", String(open));
    } catch {}
    document.documentElement.toggleAttribute("data-nav-collapsed", !open);
  }, [open, loaded]);
  const toggle = () => setOpen((o) => !o);
  return (
    <div className="min-h-screen bg-background lg:flex lg:h-screen lg:gap-4 lg:overflow-hidden lg:p-4">
      <aside
        className={`rail hidden min-h-0 shrink-0 flex-col rounded-[16px] bg-card p-2.5 lg:flex ${open ? "w-[184px]" : "w-[64px] items-center"}`}
      >
        <div className={`mb-4 flex shrink-0 items-center gap-2 ${open ? "justify-between" : "flex-col"}`}>
          <Link to="/" aria-label="Home" className="flex items-center gap-2">
            <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-primary text-[16px] font-semibold text-primary-foreground">M</span>
            {open ? <span className="rail-label text-[12px] leading-tight">M-Line</span> : null}
          </Link>
          <button type="button" onClick={toggle} aria-label={open ? "Collapse menu" : "Expand menu"} title={open ? "Collapse menu" : "Expand menu"} className="grid size-8 place-items-center rounded-[10px] text-muted-foreground hover:bg-secondary hover:text-foreground">
            {open ? <PanelLeftClose className="size-4" /> : <PanelLeftOpen className="size-4" />}
          </button>
        </div>
        <nav className="-mx-1 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1">
          {nav.map((s) => {
            const Icon = ICONS[s.to];
            return (
              <Link
                key={s.to}
                to={s.to}
                title={s.label}
                activeOptions={{ exact: s.to === "/" }}
                activeProps={{ className: "!bg-primary !text-primary-foreground" }}
                className={`flex items-center gap-3 rounded-[12px] text-[13px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground ${open ? "px-2.5 py-2" : "size-9 shrink-0 justify-center"}`}
              >
                <Icon className="size-4 shrink-0" strokeWidth={1.5} />
                {open ? <span className="rail-label">{s.label}</span> : null}
              </Link>
            );
          })}
        </nav>
        <div className="mt-3 shrink-0 border-t border-border pt-3">
          <Account user={user} compact={open} />
        </div>
      </aside>

      <div className="lg:h-full lg:min-w-0 lg:flex-1">
        <header className="flex items-center gap-3 px-4 pt-5 lg:hidden">
          <Link to="/" className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-primary font-semibold text-primary-foreground lg:hidden">
            M
          </Link>
          <MobileNav nav={nav} />
          <div className="ml-auto shrink-0 lg:hidden">
            <Account user={user} compact />
          </div>
        </header>
        <main className="px-4 py-8 lg:flex lg:h-full lg:flex-col lg:overflow-y-auto lg:px-1 lg:py-1">{children}</main>
      </div>
    </div>
  );
}

/** Phones: the current section name plus a menu that slides up with every section. */
function MobileNav({ nav }: { nav: readonly { to: string; label: string }[] }) {
  const [open, setOpen] = useState(false);
  const path = useRouterState({ select: (s) => s.location.pathname });
  const current = nav.find((s) => (s.to === "/" ? path === "/" : path.startsWith(s.to)))?.label ?? "Menu";
  return (
    <div className="lg:hidden">
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-2 rounded-[10px] bg-card px-3 py-2 text-[13px]">
        <Menu className="size-4" strokeWidth={1.5} /> {current}
      </button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="border-0 bg-background">
          <DrawerTitle className="sr-only">Sections</DrawerTitle>
          <nav className="grid grid-cols-3 gap-2 p-4 pb-8">
            {nav.map((s) => {
              const Icon = ICONS[s.to];
              return (
                <Link
                  key={s.to}
                  to={s.to}
                  onClick={() => setOpen(false)}
                  activeOptions={{ exact: s.to === "/" }}
                  activeProps={{ className: "!bg-primary !text-primary-foreground" }}
                  className="flex flex-col items-center gap-2 rounded-[14px] bg-card p-4 text-[12px] text-muted-foreground"
                >
                  <Icon className="size-5" strokeWidth={1.5} />
                  {s.label}
                </Link>
              );
            })}
          </nav>
        </DrawerContent>
      </Drawer>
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
  const initials = (user.name || user.email).split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
  return (
    <div className={compact ? "flex items-center gap-2" : "flex flex-col items-center gap-2"}>
      <ThemeToggle />
      <button type="button" onClick={signOut} title="Sign out" aria-label="Sign out" className="grid size-10 place-items-center rounded-[12px] bg-card text-muted-foreground hover:text-foreground">
        <LogOut className="size-[18px]" strokeWidth={1.5} />
      </button>
      <ChangePassword who={`${user.name || user.email} · ${ROLE_LABEL[user.role]}`}>
        <button type="button" title={`${user.name || user.email} · ${ROLE_LABEL[user.role]} · change password`} className="grid size-10 place-items-center rounded-[12px] bg-primary text-[13px] font-medium text-primary-foreground hover:bg-primary/80">
          {initials}
        </button>
      </ChangePassword>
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
      title={dark ? "Light mode" : "Dark mode"}
      aria-label={dark ? "Light mode" : "Dark mode"}
      className="grid size-10 place-items-center rounded-[12px] bg-card text-muted-foreground hover:text-foreground"
    >
      {dark ? <Sun className="size-[18px]" strokeWidth={1.5} /> : <Moon className="size-[18px]" strokeWidth={1.5} />}
    </button>
  );
}

export function PageTitle({ title, note, action }: { title: string; note?: string; action?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="display text-[40px] leading-none">{title}</h1>
        {note ? <p className="mt-3 text-[13px] text-muted-foreground">{note}</p> : null}
      </div>
      {action}
    </div>
  );
}
