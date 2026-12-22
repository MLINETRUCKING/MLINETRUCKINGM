import { Check, ChevronsUpDown, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";

type Opt = { id: string; label: string; name?: string };

/** Type-to-search picker. Keyboard: arrows move, Enter picks, Esc closes. */
export function Combobox({
  options,
  value,
  onChange,
  placeholder = "Search…",
  required,
  disabled,
  className = "",
  onCreate,
  createLabel = "Add",
}: {
  /** When set, typing a name that isn't listed offers to create it. */
  onCreate?: (label: string) => Promise<string | void> | void;
  createLabel?: string;
  options: Opt[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const current = options.find((o) => o.id === value);
  const hits = useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = t ? options.filter((o) => o.label.toLowerCase().includes(t)) : options;
    return list.slice(0, 50);
  }, [q, options]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const typed = q.trim();
  const canCreate = !!onCreate && typed.length > 0 && !options.some((o) => (o.name ?? o.label).trim().toLowerCase() === typed.toLowerCase());
  const create = async () => {
    if (!onCreate || !typed) return;
    setOpen(false);
    setQ("");
    const id = await onCreate(typed);
    if (id) onChange(id);
  };
  const pick = (o: Opt) => {
    onChange(o.id);
    setQ("");
    setOpen(false);
  };

  return (
    <div ref={box} className={`relative ${className}`}>
      <input
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={disabled}
        required={required && !value}
        placeholder={current?.label ?? placeholder}
        value={open ? q : (current?.label ?? "")}
        onFocus={() => {
          setOpen(true);
          setHi(0);
        }}
        onChange={(e) => {
          setQ(e.target.value);
          setHi(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setHi((h) => Math.min(h + 1, hits.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setHi((h) => Math.max(h - 1, 0));
          } else if (e.key === "Enter" && open) {
            e.preventDefault();
            if (hits[hi]) pick(hits[hi]);
            else if (canCreate) void create();
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
        className="w-full rounded-[10px] border-0 bg-card py-2 pl-3 pr-14 text-[14px] outline-none placeholder:text-faint focus:ring-2 focus:ring-ring"
      />
      <div className="pointer-events-none absolute inset-y-0 right-2 flex items-center gap-1 text-muted-foreground">
        {value && !disabled ? (
          <button
            type="button"
            aria-label="Clear"
            className="pointer-events-auto rounded p-0.5 hover:bg-accent"
            onClick={() => onChange("")}
          >
            <X className="size-3.5" />
          </button>
        ) : null}
        <ChevronsUpDown className="size-3.5" />
      </div>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-[10px] bg-card p-1 text-[14px] shadow-lg ring-1 ring-border"
        >
          {canCreate ? (
            <li
              role="option"
              aria-selected={false}
              onMouseDown={(e) => {
                e.preventDefault();
                void create();
              }}
              className="cursor-pointer rounded-[8px] px-3 py-1.5 font-medium text-foreground underline underline-offset-2 hover:bg-accent"
            >
              + {createLabel} “{typed}”
            </li>
          ) : null}
          {hits.length === 0 ? (
            canCreate ? null : <li className="px-3 py-2 text-muted-foreground">No match</li>
          ) : (
            hits.map((o, i) => (
              <li
                key={o.id}
                role="option"
                aria-selected={o.id === value}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(o);
                }}
                onMouseEnter={() => setHi(i)}
                className={`flex cursor-pointer items-center justify-between rounded-[8px] px-3 py-1.5 ${i === hi ? "bg-accent" : ""}`}
              >
                <span className="truncate">{o.label}</span>
                {o.id === value ? <Check className="size-3.5 text-primary" /> : null}
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
