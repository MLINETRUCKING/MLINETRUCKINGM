import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { PageHeading, SiteFooter, SiteHeader } from "@/components/tms/Chrome";
import { useTms } from "@/lib/tms/store";
import {
  CURRENCIES,
  RESET_OPTIONS,
  TERMS_OPTIONS,
  formatDocNumber,
  periodKey,
  type NumberReset,
  type TmsSettings,
} from "@/lib/tms/settings";
import { errorsOf, validateCompany } from "@/lib/tms/validate";
import { IssueList } from "@/components/tms/DocGuard";

export const Route = createFileRoute("/_authenticated/setup")({
  head: () => ({
    meta: [
      { title: "Company setup | M-LINE LINK OPERATION Operations Console" },
      {
        name: "description",
        content:
          "Guided setup for company details, currency, tax, payment terms, and invoice and receipt numbering used on every printed document.",
      },
      { property: "og:title", content: "Company setup | M-LINE LINK OPERATION Operations Console" },
      {
        property: "og:description",
        content: "Set company details, billing defaults, and document numbering in a few steps.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Setup,
});

const input =
  "mt-1 w-full rounded-sm border border-input bg-card px-2 py-1.5 text-[13px] outline-none focus:border-ring";

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  step,
  hint,
}: {
  label: string;
  value: string | number;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  step?: string;
  hint?: string;
}) {
  return (
    <label className="block text-[12px]">
      <span className="label block">{label}</span>
      <input
        type={type}
        step={step}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`${input} ${type === "number" ? "num" : ""}`}
      />
      {hint ? <span className="mt-0.5 block text-[11px] text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

const STEPS = ["Company", "Billing defaults", "Document numbering", "Review"];

function Setup() {
  const { settings, updateSettings } = useTms();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<TmsSettings>(() => ({
    ...settings,
    company: { ...settings.company },
  }));
  const [step, setStep] = useState(0);
  const [saved, setSaved] = useState(false);

  const set = (patch: Partial<TmsSettings>) => setDraft((d) => ({ ...d, ...patch }));
  const setCo = (patch: Partial<TmsSettings["company"]>) =>
    setDraft((d) => ({ ...d, company: { ...d.company, ...patch } }));

  const companyIssues = validateCompany(draft);
  const blockingStepOne = errorsOf(companyIssues).length > 0;
  const period = periodKey(draft.numberReset);
  const invoicePreview = formatDocNumber(draft.invoicePrefix, draft.invoiceNext, draft.pad, period);
  const receiptPreview = formatDocNumber(draft.receiptPrefix, draft.receiptNext, draft.pad, period);

  function save(finish: boolean) {
    updateSettings({ ...draft, onboarded: true });
    setSaved(true);
    if (finish) void navigate({ to: "/loads" });
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <PageHeading
          title={settings.onboarded ? "Company & document settings" : "Get set up"}
          note="These details print on every invoice, receipt, and settlement. You can change them any time."
        />

        <ol className="mt-4 flex flex-wrap gap-1.5 text-[12px]">
          {STEPS.map((s, i) => (
            <li key={s}>
              <button
                type="button"
                onClick={() => setStep(i)}
                className={`rounded-sm border px-2.5 py-1 ${
                  i === step
                    ? "border-primary bg-accent text-foreground"
                    : "border-input text-muted-foreground hover:bg-muted"
                }`}
              >
                {i + 1}. {s}
              </button>
            </li>
          ))}
        </ol>

        <section className="panel mt-4 px-4 py-4">
          {step === 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Legal company name" value={draft.company.name} onChange={(v) => setCo({ name: v })} placeholder="Your LLC" />
              <Field label="Owner / operator" value={draft.company.owner} onChange={(v) => setCo({ owner: v })} placeholder="Your name" />
              <Field label="Remit-to address" value={draft.company.address} onChange={(v) => setCo({ address: v })} placeholder="Street, City, ST ZIP" />
              <Field label="Phone" value={draft.company.phone} onChange={(v) => setCo({ phone: v })} placeholder="(614) 555-0100" />
              <Field label="Email" value={draft.company.email} onChange={(v) => setCo({ email: v })} placeholder="dispatch@yourdomain.com" />
              <Field label="MC number" value={draft.company.mc} onChange={(v) => setCo({ mc: v })} placeholder="MC-000000" />
              <Field label="USDOT number" value={draft.company.dot} onChange={(v) => setCo({ dot: v })} placeholder="USDOT 0000000" />
              <Field label="EIN" value={draft.company.ein} onChange={(v) => setCo({ ein: v })} placeholder="00-0000000" />
              <div className="sm:col-span-2">
                <IssueList issues={companyIssues} />
              </div>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-[12px]">
                <span className="label block">Currency</span>
                <select
                  value={draft.currency}
                  onChange={(e) => set({ currency: e.target.value as TmsSettings["currency"] })}
                  className={input}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-[12px]">
                <span className="label block">Default payment terms</span>
                <select
                  value={draft.defaultTerms}
                  onChange={(e) => set({ defaultTerms: e.target.value })}
                  className={input}
                >
                  {TERMS_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <Field label="Tax label" value={draft.taxLabel} onChange={(v) => set({ taxLabel: v })} placeholder="Sales tax / GST / HST" />
              <Field
                label="Tax rate (%)"
                type="number"
                step="0.001"
                value={draft.taxRate}
                onChange={(v) => set({ taxRate: Number(v) || 0 })}
                hint="Leave 0 if freight is not taxed."
              />
              <Field
                label="Fuel surcharge per mile"
                type="number"
                step="0.01"
                value={draft.fuelSurchargePerMile}
                onChange={(v) => set({ fuelSurchargePerMile: Number(v) || 0 })}
                hint="Broken out as its own line on invoices. 0 hides the line."
              />
            </div>
          ) : null}

          {step === 2 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Invoice prefix" value={draft.invoicePrefix} onChange={(v) => set({ invoicePrefix: v })} placeholder="INV-" />
              <Field
                label="Next invoice number"
                type="number"
                value={draft.invoiceNext}
                onChange={(v) => set({ invoiceNext: Math.max(1, Number(v) || 1) })}
              />
              <Field label="Receipt prefix" value={draft.receiptPrefix} onChange={(v) => set({ receiptPrefix: v })} placeholder="RCT-" />
              <Field
                label="Next receipt number"
                type="number"
                value={draft.receiptNext}
                onChange={(v) => set({ receiptNext: Math.max(1, Number(v) || 1) })}
              />
              <Field
                label="Digits (zero padding)"
                type="number"
                value={draft.pad}
                onChange={(v) => set({ pad: Math.min(8, Math.max(1, Number(v) || 1)) })}
                hint="4 gives 0001."
              />
              <label className="block text-[12px]">
                <span className="label block">Sequence reset</span>
                <select
                  value={draft.numberReset}
                  onChange={(e) => set({ numberReset: e.target.value as NumberReset })}
                  className={input}
                >
                  {RESET_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
              <p className="num text-[12px] text-muted-foreground sm:col-span-2">
                Next invoice: {invoicePreview} · Next receipt: {receiptPreview}
              </p>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="grid gap-3 text-[13px] sm:grid-cols-2">
              <div>
                <p className="label">Company</p>
                <p className="font-medium">{draft.company.name || "—"}</p>
                <p className="text-muted-foreground">{draft.company.address || "No address set"}</p>
                <p className="text-muted-foreground">
                  {[draft.company.phone, draft.company.email].filter(Boolean).join(" · ") || "No contact set"}
                </p>
                <p className="num text-muted-foreground">
                  {[draft.company.dot, draft.company.mc].filter(Boolean).join(" · ") || "No authority numbers"}
                </p>
              </div>
              <div>
                <p className="label">Billing</p>
                <p>
                  {draft.currency} · {draft.defaultTerms}
                </p>
                <p className="text-muted-foreground">
                  {draft.taxRate ? `${draft.taxLabel} ${draft.taxRate}%` : "No tax applied"} ·{" "}
                  {draft.fuelSurchargePerMile
                    ? `FSC ${draft.fuelSurchargePerMile}/mi`
                    : "No fuel surcharge"}
                </p>
                <p className="num text-muted-foreground">
                  {invoicePreview} / {receiptPreview}
                </p>
              </div>
              <div className="sm:col-span-2">
                <IssueList issues={companyIssues} />
              </div>
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="rounded-sm border border-input px-3 py-1.5 text-[13px] hover:bg-muted disabled:opacity-40"
            >
              Back
            </button>
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                disabled={step === 0 && blockingStepOne}
                onClick={() => setStep((s) => s + 1)}
                className="rounded-sm bg-primary px-3 py-1.5 text-[13px] text-primary-foreground disabled:opacity-40"
              >
                Continue
              </button>
            ) : (
              <button
                type="button"
                disabled={blockingStepOne}
                onClick={() => save(true)}
                className="rounded-sm bg-primary px-3 py-1.5 text-[13px] text-primary-foreground disabled:opacity-40"
              >
                Save & start entering loads
              </button>
            )}
            <button
              type="button"
              onClick={() => save(false)}
              className="rounded-sm border border-input px-3 py-1.5 text-[13px] hover:bg-muted"
            >
              Save
            </button>
            {saved ? <span className="text-[12px] text-muted-foreground">Settings saved.</span> : null}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
