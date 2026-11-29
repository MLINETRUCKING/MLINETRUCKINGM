import { useState, type FormEvent } from "react";

export interface FieldDef {
  name: string;
  label: string;
  type?: "text" | "number" | "date" | "select";
  options?: readonly string[];
  required?: boolean;
  placeholder?: string;
  defaultValue?: string | number;
  step?: string;
  span?: 1 | 2 | 3;
}

export type FormValues = Record<string, string>;

export function fieldNum(v: string | undefined) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

const inputClass =
  "w-full rounded-sm border border-input bg-card px-2 py-1.5 text-[13px] outline-none focus:border-ring";

export function RecordForm({
  fields,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  fields: FieldDef[];
  submitLabel: string;
  onSubmit: (values: FormValues) => void;
  onCancel: () => void;
}) {
  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const values: FormValues = {};
    for (const f of fields) values[f.name] = String(fd.get(f.name) ?? "").trim();
    onSubmit(values);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="panel mt-3 grid gap-3 bg-subtle px-4 py-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      {fields.map((f) => (
        <label
          key={f.name}
          className={
            f.span === 3 ? "lg:col-span-3 sm:col-span-2" : f.span === 2 ? "sm:col-span-2" : ""
          }
        >
          <span className="label block">{f.label}</span>
          {f.type === "select" ? (
            <select
              name={f.name}
              required={f.required}
              defaultValue={f.defaultValue as string}
              className={`${inputClass} mt-1`}
            >
              {(f.options ?? []).map((o) => (
                <option key={o} value={o}>
                  {o === "" ? "—" : o}
                </option>
              ))}
            </select>
          ) : (
            <input
              name={f.name}
              type={f.type ?? "text"}
              step={f.step}
              required={f.required}
              placeholder={f.placeholder}
              defaultValue={f.defaultValue}
              className={`${inputClass} mt-1 ${f.type === "number" ? "num" : ""}`}
            />
          )}
        </label>
      ))}

      <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
        <button
          type="submit"
          className="rounded-sm bg-primary px-3 py-1.5 text-[13px] text-primary-foreground"
        >
          {submitLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-sm border border-input px-3 py-1.5 text-[13px] hover:bg-muted"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function AddSection({
  buttonLabel,
  fields,
  submitLabel,
  onSubmit,
}: {
  buttonLabel: string;
  fields: FieldDef[];
  submitLabel: string;
  onSubmit: (values: FormValues) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="no-print">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-sm bg-primary px-3 py-1.5 text-[13px] text-primary-foreground"
        >
          {buttonLabel}
        </button>
      ) : (
        <RecordForm
          fields={fields}
          submitLabel={submitLabel}
          onCancel={() => setOpen(false)}
          onSubmit={(v) => {
            onSubmit(v);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

const TONES = {
  neutral: "border-input text-foreground hover:bg-muted",
  edit: "border-[#2f6fb3] bg-[#eaf2fb] text-[#1d4e85] hover:bg-[#dce9f8]",
  danger: "border-[#d9a7a1] bg-[#fdeceb] text-destructive hover:bg-[#fbdedb]",
  go: "border-[#2f8f5b] bg-[#e9f6ef] text-success hover:bg-[#daf0e5]",
} as const;

export type RowTone = keyof typeof TONES;

export function RowButton({
  onClick,
  children,
  tone = "neutral",
}: {
  onClick: () => void;
  children: React.ReactNode;
  tone?: RowTone;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-sm border px-2 py-0.5 text-[12px] font-medium transition-colors ${TONES[tone]}`}
    >
      {children}
    </button>
  );
}

/** Copy a record's current values onto the field list so a form opens pre-filled. */
export function withDefaults(fields: FieldDef[], rec: Record<string, unknown>): FieldDef[] {
  return fields.map((f) => {
    const v = rec[f.name];
    return {
      ...f,
      defaultValue: v === undefined || v === null ? (f.defaultValue ?? "") : (v as string | number),
    };
  });
}

/** Inline "edit this record" panel: same fields as the add form, pre-filled. */
export function EditPanel({
  title,
  fields,
  record,
  onSave,
  onCancel,
  submitLabel = "Save changes",
}: {
  title?: string;
  fields: FieldDef[];
  record: Record<string, unknown>;
  onSave: (values: FormValues) => void;
  onCancel: () => void;
  submitLabel?: string;
}) {
  return (
    <div className="no-print border-l-2 border-[#2f6fb3] bg-[#f5f9fe] px-3 py-2">
      {title ? <p className="label text-[#1d4e85]">{title}</p> : null}
      <RecordForm
        fields={withDefaults(fields, record)}
        submitLabel={submitLabel}
        onSubmit={onSave}
        onCancel={onCancel}
      />
    </div>
  );
}

export const selectClass = inputClass;
