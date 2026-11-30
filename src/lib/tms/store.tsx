import { useQuery, useQueryClient } from "@tanstack/react-query";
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
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import {
  assignDocNumberFn,
  deleteRecordFn,
  getWorkspace,
  replaceRecordsFn,
  resetWorkspaceFn,
  saveRecordFn,
  saveSettingsFn,
} from "@/features/workspace/workspace.functions";
import type { MemberInfo } from "@/features/workspace/server/workspace.service";

import {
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
import { DEFAULT_SETTINGS, type TmsSettings } from "./settings";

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

export type Membership = MemberInfo;

type Key = Exclude<keyof TmsState, "settings">;
type Row<K extends Key> = TmsState[K][number];

const empty = (): TmsState => ({
  loads: [],
  clients: [],
  employees: [],
  trucks: [],
  expenses: [],
  maintenance: [],
  ifta: [],
  settlements: [],
  settings: { ...DEFAULT_SETTINGS, company: { ...DEFAULT_SETTINGS.company } },
});

interface Workspace {
  member: Membership;
  state: TmsState;
}

interface Api {
  state: TmsState;
  /** True once the first server load has finished. */
  hydrated: boolean;
  add: <K extends Key>(key: K, row: Row<K>) => void;
  update: <K extends Key>(key: K, id: string, patch: Partial<Row<K>>) => void;
  remove: (key: Key, id: string) => void;
  /** Replace every record of one kind (backup restore / import). All-or-nothing on the server. */
  replace: <K extends Key>(key: K, rows: TmsState[K]) => Promise<void>;
  settings: TmsSettings;
  updateSettings: (patch: Partial<TmsSettings>) => void;
  /** Give a load its invoice/receipt number (issued once, atomically, on the server). */
  assignNumber: (loadId: string, kind: "invoice" | "receipt") => Promise<string>;
  resetAll: () => Promise<void>;
  /** Signed-in account, business and permission level (null while loading / signed out). */
  member: Membership | null;
  isOwner: boolean;
  refreshMember: () => Promise<void>;
}

const Ctx = createContext<Api | null>(null);

/** How often open screens pick up changes made by other people. */
const REFRESH_MS = 30_000;

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

/**
 * Saves are queued per record: only the newest version is sent, one at a time, so an
 * older save can never land after a newer one (e.g. while typing in a field).
 */
type Pending = { kind: Key | "settings"; id: string; value: unknown; deleted?: boolean };

export function TmsProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [userId, setUserId] = useState<string | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setUserId(data.session?.user.id ?? null);
      setSessionChecked(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
      if (!session) queryClient.removeQueries({ queryKey: ["workspace"] });
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  const queryKey = useMemo(() => ["workspace", userId] as const, [userId]);

  // Local edits not yet confirmed by the server; re-applied over every fetch.
  const pending = useRef(new Map<string, Pending>());
  const inFlight = useRef(new Set<string>());

  const overlay = useCallback((ws: Workspace): Workspace => {
    if (!pending.current.size) return ws;
    const state = { ...ws.state };
    for (const p of pending.current.values()) {
      if (p.kind === "settings") {
        state.settings = p.value as TmsSettings;
        continue;
      }
      const rows = state[p.kind] as { id: string }[];
      const without = rows.filter((r) => r.id !== p.id);
      state[p.kind] = (p.deleted ? without : rows.some((r) => r.id === p.id)
        ? rows.map((r) => (r.id === p.id ? (p.value as { id: string }) : r))
        : [p.value as { id: string }, ...rows]) as never;
    }
    return { ...ws, state };
  }, []);

  const query = useQuery({
    queryKey,
    queryFn: async () => overlay((await getWorkspace()) as Workspace),
    enabled: !!userId,
    staleTime: 10_000,
    refetchOnWindowFocus: true,
    refetchInterval: REFRESH_MS,
    retry: 1,
  });

  const workspace = query.data;
  const state = workspace?.state ?? empty();
  const member = workspace?.member ?? null;

  // Shown once if the account isn't linked to a business, or the server is unreachable.
  useEffect(() => {
    if (query.error) toast.error(errorText(query.error));
  }, [query.error]);

  useEffect(() => {
    setMoneyCurrency(state.settings?.currency ?? "USD");
  }, [state.settings?.currency]);

  /** Apply a change to the cached workspace immediately. */
  const patchCache = useCallback(
    (fn: (s: TmsState) => TmsState) => {
      queryClient.setQueryData<Workspace>(queryKey, (ws) => (ws ? { ...ws, state: fn(ws.state) } : ws));
    },
    [queryClient, queryKey],
  );

  const flush = useCallback(
    async (slot: string) => {
      if (inFlight.current.has(slot)) return;
      inFlight.current.add(slot);
      try {
        while (pending.current.has(slot)) {
          const job = pending.current.get(slot)!;
          try {
            if (job.kind === "settings") await saveSettingsFn({ data: job.value as never });
            else if (job.deleted) await deleteRecordFn({ data: { kind: job.kind, id: job.id } });
            else await saveRecordFn({ data: { kind: job.kind, row: job.value as never } });
            // Only clear if nothing newer was queued while this one was saving.
            if (pending.current.get(slot) === job) pending.current.delete(slot);
          } catch (e) {
            if (pending.current.get(slot) === job) pending.current.delete(slot);
            toast.error(errorText(e));
            // Show the server's truth again.
            void queryClient.invalidateQueries({ queryKey });
          }
        }
      } finally {
        inFlight.current.delete(slot);
      }
    },
    [queryClient, queryKey],
  );

  const enqueue = useCallback(
    (p: Pending) => {
      const slot = `${p.kind}:${p.id}`;
      pending.current.set(slot, p);
      void flush(slot);
    },
    [flush],
  );

  const add: Api["add"] = useCallback(
    (key, row) => {
      const r = row as { id: string };
      patchCache((s) => ({ ...s, [key]: [r, ...(s[key] as { id: string }[]).filter((x) => x.id !== r.id)] }));
      enqueue({ kind: key, id: r.id, value: r });
    },
    [patchCache, enqueue],
  );

  const update: Api["update"] = useCallback(
    (key, id, patch) => {
      let changed: { id: string } | undefined;
      patchCache((s) => {
        const rows = (s[key] as { id: string }[]).map((r) => {
          if (r.id !== id) return r;
          changed = { ...r, ...patch };
          return changed;
        });
        return { ...s, [key]: rows };
      });
      if (changed) enqueue({ kind: key, id, value: changed });
    },
    [patchCache, enqueue],
  );

  const remove: Api["remove"] = useCallback(
    (key, id) => {
      patchCache((s) => ({ ...s, [key]: (s[key] as { id: string }[]).filter((r) => r.id !== id) }));
      enqueue({ kind: key, id, value: null, deleted: true });
    },
    [patchCache, enqueue],
  );

  const replace: Api["replace"] = useCallback(
    async (key, rows) => {
      try {
        await replaceRecordsFn({ data: { kind: key, rows: rows as never } });
      } catch (e) {
        toast.error(errorText(e));
        throw e;
      } finally {
        await queryClient.invalidateQueries({ queryKey });
      }
    },
    [queryClient, queryKey],
  );

  const updateSettings: Api["updateSettings"] = useCallback(
    (patch) => {
      let next: TmsSettings | undefined;
      patchCache((s) => {
        next = { ...s.settings, ...patch, company: { ...s.settings.company, ...(patch.company ?? {}) } };
        return { ...s, settings: next };
      });
      if (next) enqueue({ kind: "settings", id: "default", value: next });
    },
    [patchCache, enqueue],
  );

  const assignNumber: Api["assignNumber"] = useCallback(
    async (loadId, kind) => {
      const { number } = await assignDocNumberFn({ data: { loadId, kind } });
      patchCache((s) => ({
        ...s,
        loads: s.loads.map((l) =>
          l.id === loadId ? { ...l, ...(kind === "invoice" ? { invoiceNumber: number } : { receiptNumber: number }) } : l,
        ),
      }));
      void queryClient.invalidateQueries({ queryKey });
      return number;
    },
    [patchCache, queryClient, queryKey],
  );

  const resetAll = useCallback(async () => {
    pending.current.clear();
    try {
      await resetWorkspaceFn();
    } catch (e) {
      toast.error(errorText(e));
    }
    await queryClient.invalidateQueries({ queryKey });
  }, [queryClient, queryKey]);

  const refreshMember = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey });
  }, [queryClient, queryKey]);

  const value = useMemo<Api>(
    () => ({
      state,
      hydrated: sessionChecked && (!userId || !query.isPending),
      add,
      update,
      remove,
      replace,
      settings: state.settings,
      updateSettings,
      assignNumber,
      resetAll,
      member,
      isOwner: member?.role === "owner",
      refreshMember,
    }),
    [state, sessionChecked, userId, query.isPending, add, update, remove, replace, updateSettings, assignNumber, resetAll, member, refreshMember],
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
