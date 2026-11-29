import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  CLIENTS,
  EMPLOYEES,
  EXPENSES,
  IFTA,
  LOADS,
  MAINTENANCE,
  SETTLEMENTS,
  TRUCKS,
  type Client,
  type Employee,
  type Expense,
  type IftaEntry,
  type Load,
  type MaintenanceRecord,
  type Settlement,
  type Truck,
  setMoneyCurrency,
} from "./data";

import {
  DEFAULT_SETTINGS,
  formatDocNumber,
  periodKey,
  type TmsSettings,
} from "./settings";
import { supabase } from "@/integrations/supabase/client";
import {
  deleteKind,
  deleteRow,
  fetchMembership,
  fetchRecords,
  pushRow,
  pushRows,
  pushSettings,
  type Membership,
} from "./cloud";

const STORAGE_KEY = "blh-tms-v2";

export interface TmsState {
  loads: Load[];
  clients: Client[];
  employees: Employee[];
  trucks: Truck[];
  expenses: Expense[];
  maintenance: MaintenanceRecord[];
  ifta: IftaEntry[];
  settlements: Settlement[];
  settings: TmsSettings;
}

const seed = (): TmsState => ({
  loads: LOADS.map((l) => ({
    invoiceStatus: l.status === "Invoiced" ? ("Sent" as const) : ("Not invoiced" as const),
    truckId: "",
    ...l,
  })),
  clients: [...CLIENTS],
  employees: [...EMPLOYEES],
  trucks: [...TRUCKS],
  expenses: [...EXPENSES],
  maintenance: [...MAINTENANCE],
  ifta: [...IFTA],
  settlements: [...SETTLEMENTS],
  settings: { ...DEFAULT_SETTINGS, company: { ...DEFAULT_SETTINGS.company } },
});

type Key = Exclude<keyof TmsState, "settings">;

const KEYS: Key[] = [
  "loads",
  "clients",
  "employees",
  "trucks",
  "expenses",
  "maintenance",
  "ifta",
  "settlements",
];


interface Api {
  state: TmsState;
  hydrated: boolean;
  add: <K extends Key>(key: K, row: TmsState[K][number]) => void;
  update: <K extends Key>(key: K, id: string, patch: Partial<TmsState[K][number]>) => void;
  remove: (key: Key, id: string) => void;
  replace: <K extends Key>(key: K, rows: TmsState[K]) => void;
  settings: TmsSettings;
  updateSettings: (patch: Partial<TmsSettings>) => void;
  /** Consume and return the next invoice/receipt number, honouring sequence resets. */
  issueNumber: (kind: "invoice" | "receipt") => string;
  resetAll: () => void;
  /** Signed-in account, business and permission level (null while loading / signed out). */
  member: Membership | null;
  isOwner: boolean;
  refreshMember: () => Promise<void>;
}

const Ctx = createContext<Api | null>(null);

export function TmsProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<TmsState>(seed);
  const [hydrated, setHydrated] = useState(false);
  const [member, setMember] = useState<Membership | null>(null);
  const ownerRef = useRef<string | null>(null);
  const canWriteAll = member?.role === "owner";

  ownerRef.current = member?.ownerId ?? null;

  // Fast local cache first so the console renders instantly.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<TmsState>;
        setState((prev) => ({
          ...prev,
          ...parsed,
          settings: {
            ...prev.settings,
            ...(parsed.settings ?? {}),
            company: { ...prev.settings.company, ...(parsed.settings?.company ?? {}) },
          },
        }));
      }
    } catch {
      /* corrupt or unavailable storage — keep seed data */
    }
    setHydrated(true);
  }, []);

  const loadCloud = useCallback(async () => {
    const m = await fetchMembership().catch(() => null);
    setMember(m);
    if (!m) return;
    if (m.role !== "owner") {
      // Drivers never hold the back-office records, even from a shared browser cache.
      setState((prev) => ({
        ...prev,
        clients: [],
        employees: [],
        expenses: [],
        maintenance: [],
        ifta: [],
        settlements: [],

      }));
    }
    if (!m.ownerId) return;
    try {
      const { groups, settings } = await fetchRecords(m.ownerId);
      setState((prev) => {
        const next: TmsState = { ...prev };
        for (const key of KEYS) {
          if (groups[key]) next[key] = groups[key] as never;
        }
        if (settings) {
          const s = settings as Partial<TmsSettings>;
          next.settings = {
            ...prev.settings,
            ...s,
            company: { ...prev.settings.company, ...(s.company ?? {}) },
          };
        }
        return next;
      });

      // First sign-in on a browser that already holds local records: upload them once.
      if (m.role === "owner") {
        setState((prev) => {
          for (const key of KEYS) {
            const rows = prev[key] as { id: string }[];
            if (!groups[key]?.length && rows.length) void pushRows(m.ownerId!, key, rows);
          }
          if (!settings) void pushSettings(m.ownerId!, prev.settings);
          return prev;
        });
      }
    } catch {
      /* offline or not permitted — keep what we have */
    }
  }, []);

  useEffect(() => {
    void loadCloud();
  }, [loadCloud]);

  // Live updates: every device on this business sees loads as they change.
  const ownerId = member?.ownerId ?? null;
  useEffect(() => {
    if (!ownerId) return;
    const channel = supabase
      .channel(`records-${ownerId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "records", filter: `owner_id=eq.${ownerId}` },
        (payload) => {
          const row = (payload.new ?? payload.old) as
            | { kind?: string; row_id?: string; data?: unknown }
            | undefined;
          if (!row?.kind || !row.row_id) return;
          const kind = row.kind as Key | "settings";

          if (kind === "settings") {
            if (payload.eventType === "DELETE") return;
            const s = (payload.new as { data?: Partial<TmsSettings> }).data ?? {};
            setState((prev) => ({
              ...prev,
              settings: {
                ...prev.settings,
                ...s,
                company: { ...prev.settings.company, ...(s.company ?? {}) },
              },
            }));
            return;
          }
          if (!KEYS.includes(kind as Key)) return;

          setState((prev) => {
            const rows = prev[kind as Key] as { id: string }[];
            if (payload.eventType === "DELETE") {
              return { ...prev, [kind]: rows.filter((r) => r.id !== row.row_id) } as TmsState;
            }
            const incoming = (payload.new as { data?: { id: string } }).data;
            if (!incoming?.id) return prev;
            const exists = rows.some((r) => r.id === incoming.id);
            const next = exists
              ? rows.map((r) => (r.id === incoming.id ? { ...r, ...incoming } : r))
              : [incoming, ...rows];
            return { ...prev, [kind]: next } as TmsState;
          });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [ownerId]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage full or blocked */
    }
  }, [state, hydrated]);

  const add: Api["add"] = useCallback((key, row) => {
    setState((prev) => ({ ...prev, [key]: [row, ...(prev[key] as unknown[])] }) as TmsState);
    if (ownerRef.current) void pushRow(ownerRef.current, key, row as { id: string });
  }, []);

  const update: Api["update"] = useCallback((key, id, patch) => {
    setState((prev) => {
      const rows = (prev[key] as { id: string }[]).map((r) =>
        r.id === id ? { ...r, ...patch } : r,
      );
      const changed = rows.find((r) => r.id === id);
      if (ownerRef.current && changed) void pushRow(ownerRef.current, key, changed);
      return { ...prev, [key]: rows } as TmsState;
    });
  }, []);

  const remove: Api["remove"] = useCallback((key, id) => {
    setState(
      (prev) =>
        ({
          ...prev,
          [key]: (prev[key] as { id: string }[]).filter((r) => r.id !== id),
        }) as TmsState,
    );
    if (ownerRef.current) void deleteRow(ownerRef.current, key, id);
  }, []);

  const replace: Api["replace"] = useCallback((key, rows) => {
    setState((prev) => ({ ...prev, [key]: rows }) as TmsState);
    if (ownerRef.current) {
      const owner = ownerRef.current;
      void deleteKind(owner, key).then(() => pushRows(owner, key, rows as { id: string }[]));
    }
  }, []);

  useEffect(() => {
    setMoneyCurrency(state.settings?.currency ?? "USD");
  }, [state.settings?.currency]);

  const updateSettings: Api["updateSettings"] = useCallback((patch) => {
    setState((prev) => {
      const settings = {
        ...prev.settings,
        ...patch,
        company: { ...prev.settings.company, ...(patch.company ?? {}) },
      };
      if (ownerRef.current) void pushSettings(ownerRef.current, settings);
      return { ...prev, settings };
    });
  }, []);

  const issueNumber: Api["issueNumber"] = useCallback((kind) => {
    let issued = "";
    setState((prev) => {
      const s = prev.settings;
      const period = periodKey(s.numberReset);
      const fresh = s.numberReset !== "never" && s.sequencePeriod !== period;
      const seq = fresh ? 1 : kind === "invoice" ? s.invoiceNext : s.receiptNext;
      issued = formatDocNumber(
        kind === "invoice" ? s.invoicePrefix : s.receiptPrefix,
        seq,
        s.pad,
        period,
      );
      const nextSeq = seq + 1;
      const settings = {
        ...s,
        sequencePeriod: period,
        invoiceNext: kind === "invoice" ? nextSeq : fresh ? 1 : s.invoiceNext,
        receiptNext: kind === "receipt" ? nextSeq : fresh ? 1 : s.receiptNext,
      };
      if (ownerRef.current) void pushSettings(ownerRef.current, settings);
      return { ...prev, settings };
    });
    return issued;
  }, []);

  const resetAll = useCallback(() => {
    setState(seed());
    const owner = ownerRef.current;
    if (owner) {
      for (const key of KEYS) void deleteKind(owner, key);
      void pushSettings(owner, seed().settings);
    }
  }, []);

  const value = useMemo(
    () => ({
      state,
      hydrated,
      add,
      update,
      remove,
      replace,
      settings: state.settings,
      updateSettings,
      issueNumber,
      resetAll,
      member,
      isOwner: !!canWriteAll,
      refreshMember: loadCloud,
    }),
    [
      state,
      hydrated,
      add,
      update,
      remove,
      replace,
      updateSettings,
      issueNumber,
      resetAll,
      member,
      canWriteAll,
      loadCloud,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTms() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useTms must be used inside <TmsProvider>");
  return ctx;
}

/** Sequential id like L-24119 based on the highest existing numeric suffix. */
export function nextId(prefix: string, rows: { id: string }[], fallback: number) {
  const nums = rows
    .map((r) => Number(r.id.replace(/\D/g, "")))
    .filter((n) => Number.isFinite(n) && n > 0);
  const next = (nums.length ? Math.max(...nums) : fallback) + 1;
  return `${prefix}${next}`;
}

export const today = () => new Date().toISOString().slice(0, 10);
