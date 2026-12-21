import { CalendarDays } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { mdy } from "@/lib/dates";

/** Turn typed MM/DD/YYYY into YYYY-MM-DD, or null if it isn't a real date yet. */
function toIso(text: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!m) return null;
  const [mm, dd, yyyy] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(yyyy, mm - 1, dd));
  if (d.getUTCMonth() !== mm - 1 || d.getUTCDate() !== dd) return null;
  return `${yyyy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

/** Adds the slashes while typing digits: 12212026 → 12/21/2026. */
function mask(raw: string) {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (raw.includes("/")) return raw.replace(/[^\d/]/g, "").slice(0, 10);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

type ChangeEvent = { target: { value: string } };

/**
 * Date field that always reads and types MM/DD/YYYY, whatever the browser's language,
 * with a calendar button. Value in and out is YYYY-MM-DD (or "").
 */
export function DateInput({
  value,
  onChange,
  className = "",
  required,
  disabled,
  "aria-label": ariaLabel,
  onBlur,
}: {
  onBlur?: () => unknown;
  value: string;
  onChange: (e: ChangeEvent) => void;
  className?: string;
  required?: boolean;
  disabled?: boolean;
  "aria-label"?: string;
}) {
  const [text, setText] = useState(mdy(value));
  const [focused, setFocused] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!focused) setText(mdy(value));
  }, [value, focused]);
  const bad = text !== "" && toIso(text) === null;

  return (
    <span className="relative block">
      <input
        type="text"
        inputMode="numeric"
        placeholder="MM/DD/YYYY"
        aria-label={ariaLabel}
        aria-invalid={bad || undefined}
        required={required}
        disabled={disabled}
        value={text}
        pattern="\d{1,2}/\d{1,2}/\d{4}"
        title="MM/DD/YYYY"
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          setText(mdy(value));
          onBlur?.();
        }}
        onChange={(e) => {
          const t = mask(e.target.value);
          setText(t);
          if (t === "") onChange({ target: { value: "" } });
          else {
            const iso = toIso(t);
            if (iso) onChange({ target: { value: iso } });
          }
        }}
        className={`${className} pr-9 ${bad ? "ring-2 ring-destructive/60" : ""}`}
      />
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        aria-label="Open calendar"
        onClick={() => picker.current?.showPicker?.()}
        className="absolute inset-y-0 right-2 flex items-center text-muted-foreground hover:text-foreground disabled:opacity-50"
      >
        <CalendarDays className="size-4" />
      </button>
      <input
        ref={picker}
        type="date"
        tabIndex={-1}
        aria-hidden
        value={value}
        onChange={(e) => onChange({ target: { value: e.target.value } })}
        className="pointer-events-none absolute bottom-0 right-0 h-0 w-0 opacity-0"
      />
    </span>
  );
}
