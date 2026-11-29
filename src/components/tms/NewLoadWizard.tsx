import { useState } from "react";
import { money, type Load, type LoadStatus } from "@/lib/tms/data";
import { nextId, today, useTms } from "@/lib/tms/store";
import { errorsOf, validateLoad, warningsOf } from "@/lib/tms/validate";
import { IssueList } from "@/components/tms/DocGuard";

const input =
  "mt-1 w-full rounded-sm border border-input bg-card px-2 py-1.5 text-[13px] outline-none focus:border-ring";

const STEPS = ["Client & lane", "Schedule & stops", "Assignment", "Billing"];

interface Draft {
  client: string;
  loadNumber: string;
  brokerLoadNumber: string;
  brokerName: string;
  brokerMc: string;
  fuelSurcharge: string;
  origin: string;
  destination: string;
  stops: string[];
  miles: string;
  pickup: string;
  delivery: string;
  driver: string;
  truckId: string;
  rate: string;
  accessorials: string;
  accessorialNote: string;
  poNumber: string;
  commodity: string;
  weightLbs: string;
  status: LoadStatus;
  notes: string;
}

const emptyDraft = (): Draft => ({
  client: "",
  loadNumber: "",
  brokerLoadNumber: "",
  brokerName: "",
  brokerMc: "",
  fuelSurcharge: "",
  origin: "",
  destination: "",
  stops: [],
  miles: "",
  pickup: today(),
  delivery: today(),
  driver: "",
  truckId: "",
  rate: "",
  accessorials: "",
  accessorialNote: "",
  poNumber: "",
  commodity: "",
  weightLbs: "",
  status: "Booked",
  notes: "",
});

function Text({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  step,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  step?: string;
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
    </label>
  );
}

/** Multi-step booking form: lane, schedule and stops, assignment, then billing. */
export function NewLoadWizard() {
  const { state, add, settings } = useTms();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [d, setD] = useState<Draft>(emptyDraft);

  const set = (patch: Partial<Draft>) => setD((prev) => ({ ...prev, ...patch }));

  const autoNumber = nextId("L-", state.loads, 1000);
  const candidate: Load = {
    id: autoNumber,
    loadNumber: d.loadNumber.trim() || autoNumber,
    brokerLoadNumber: d.brokerLoadNumber.trim(),
    brokerName: d.brokerName.trim(),
    brokerMc: d.brokerMc.trim(),
    fuelSurcharge: Number(d.fuelSurcharge) || 0,
    client: d.client,
    origin: d.origin,
    destination: d.destination,
    miles: Number(d.miles) || 0,
    pickup: d.pickup,
    delivery: d.delivery,
    driver: d.driver,
    rate: Number(d.rate) || 0,
    status: d.status,
    commodity: d.commodity,
    weightLbs: Number(d.weightLbs) || 0,
    truckId: d.truckId,
    invoiceStatus: "Not invoiced",
    stops: d.stops.filter((s) => s.trim() !== ""),
    poNumber: d.poNumber,
    accessorials: Number(d.accessorials) || 0,
    accessorialNote: d.accessorialNote,
    notes: d.notes,
  };

  const issues = validateLoad(candidate);
  const errors = errorsOf(issues);
  const warnings = warningsOf(issues);
  const total = candidate.rate + (candidate.accessorials ?? 0) + (candidate.fuelSurcharge ?? 0);
  const datesBackwards = d.pickup && d.delivery && d.delivery < d.pickup;

  function book() {
    add("loads", candidate);
    setD(emptyDraft());
    setStep(0);
    setOpen(false);
  }

  if (!open)
    return (
      <div className="no-print">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-sm bg-primary px-3 py-1.5 text-[13px] font-medium text-primary-foreground"
        >
          New load
        </button>
      </div>
    );

  return (
    <div className="panel no-print mt-3 bg-subtle px-4 py-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {STEPS.map((s, i) => (
          <button
            key={s}
            type="button"
            onClick={() => setStep(i)}
            className={`rounded-sm border px-2.5 py-1 text-[12px] ${
              i === step
                ? "border-primary bg-accent text-foreground"
                : "border-input text-muted-foreground hover:bg-muted"
            }`}
          >
            {i + 1}. {s}
          </button>
        ))}
        <span className="num ml-auto text-[12px] text-muted-foreground">{candidate.id}</span>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {step === 0 ? (
          <>
            <label className="block text-[12px]">
              <span className="label block">Client</span>
              <input
                list="wizard-clients"
                value={d.client}
                onChange={(e) => set({ client: e.target.value })}
                placeholder="Billing customer"
                className={input}
              />
              <datalist id="wizard-clients">
                {state.clients.map((c) => (
                  <option key={c.id} value={c.name} />
                ))}
              </datalist>
            </label>
            <Text label="Pickup city" value={d.origin} onChange={(v) => set({ origin: v })} placeholder="Columbus, OH" />
            <Text label="Delivery city" value={d.destination} onChange={(v) => set({ destination: v })} placeholder="Chicago, IL" />
            <Text label="Loaded miles" type="number" value={d.miles} onChange={(v) => set({ miles: v })} />
            <Text label="Company load # (auto)" value={d.loadNumber} onChange={(v) => set({ loadNumber: v })} placeholder={autoNumber} />
            <Text label="Broker load # (rate con)" value={d.brokerLoadNumber} onChange={(v) => set({ brokerLoadNumber: v })} />
            <Text label="Broker / shipper" value={d.brokerName} onChange={(v) => set({ brokerName: v })} />
            <Text label="Broker MC #" value={d.brokerMc} onChange={(v) => set({ brokerMc: v })} />
            <Text label="Commodity" value={d.commodity} onChange={(v) => set({ commodity: v })} />
            <Text label="Weight (lbs)" type="number" value={d.weightLbs} onChange={(v) => set({ weightLbs: v })} />
          </>
        ) : null}

        {step === 1 ? (
          <>
            <Text label="Pickup date" type="date" value={d.pickup} onChange={(v) => set({ pickup: v })} />
            <Text label="Delivery date" type="date" value={d.delivery} onChange={(v) => set({ delivery: v })} />
            <label className="block text-[12px]">
              <span className="label block">Status</span>
              <select
                value={d.status}
                onChange={(e) => set({ status: e.target.value as LoadStatus })}
                className={input}
              >
                {["Booked", "In transit", "Delivered", "Invoiced"].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <div className="sm:col-span-2 lg:col-span-3">
              <span className="label block">Intermediate stops</span>
              {d.stops.map((s, i) => (
                <div key={i} className="mt-1 flex gap-1.5">
                  <input
                    value={s}
                    onChange={(e) =>
                      set({ stops: d.stops.map((x, xi) => (xi === i ? e.target.value : x)) })
                    }
                    placeholder={`Stop ${i + 1} — city or facility`}
                    className={`${input} mt-0`}
                  />
                  <button
                    type="button"
                    onClick={() => set({ stops: d.stops.filter((_, xi) => xi !== i) })}
                    className="rounded-sm border border-input px-2 text-[12px] hover:bg-muted"
                  >
                    Remove
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => set({ stops: [...d.stops, ""] })}
                className="mt-2 rounded-sm border border-input px-2 py-0.5 text-[12px] hover:bg-muted"
              >
                Add stop
              </button>
              {datesBackwards ? (
                <p className="mt-2 text-[12px] text-destructive">
                  Delivery date is before the pickup date.
                </p>
              ) : null}
            </div>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <label className="block text-[12px]">
              <span className="label block">Driver</span>
              <select value={d.driver} onChange={(e) => set({ driver: e.target.value })} className={input}>
                <option value="">Unassigned</option>
                {state.employees.map((e) => (
                  <option key={e.id} value={e.name}>
                    {e.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[12px]">
              <span className="label block">Truck</span>
              <select value={d.truckId} onChange={(e) => set({ truckId: e.target.value })} className={input}>
                <option value="">—</option>
                {state.trucks.map((t) => (
                  <option key={t.id} value={t.id}>
                    Unit {t.unit} — {t.make} {t.model}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[12px] sm:col-span-2 lg:col-span-3">
              <span className="label block">Dispatch notes</span>
              <textarea
                value={d.notes}
                onChange={(e) => set({ notes: e.target.value })}
                rows={3}
                className={input}
              />
            </label>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Text label="Line-haul rate" type="number" step="0.01" value={d.rate} onChange={(v) => set({ rate: v })} />
            <Text label="Fuel surcharge" type="number" step="0.01" value={d.fuelSurcharge} onChange={(v) => set({ fuelSurcharge: v })} />
            <Text label="Accessorials" type="number" step="0.01" value={d.accessorials} onChange={(v) => set({ accessorials: v })} />
            <Text label="Accessorial note" value={d.accessorialNote} onChange={(v) => set({ accessorialNote: v })} placeholder="Detention, lumper…" />
            <Text label="Client PO / reference" value={d.poNumber} onChange={(v) => set({ poNumber: v })} />
            <div className="sm:col-span-2 lg:col-span-3 text-[12px] text-muted-foreground">
              <p className="num">
                Expected billing {money(total)}
                {candidate.miles ? ` · ${money(total / candidate.miles)}/mi` : ""} · terms{" "}
                {state.clients.find((c) => c.name === d.client)?.terms || settings.defaultTerms}
              </p>
              <IssueList issues={[...errors, ...warnings]} />
            </div>
          </>
        ) : null}
      </div>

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
            onClick={() => setStep((s) => s + 1)}
            className="rounded-sm bg-primary px-3 py-1.5 text-[13px] text-primary-foreground"
          >
            Continue
          </button>
        ) : (
          <button
            type="button"
            disabled={errors.length > 0 || !!datesBackwards}
            onClick={book}
            className="rounded-sm bg-primary px-3 py-1.5 text-[13px] text-primary-foreground disabled:opacity-40"
          >
            Book load
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setStep(0);
          }}
          className="rounded-sm border border-input px-3 py-1.5 text-[13px] hover:bg-muted"
        >
          Cancel
        </button>
        {errors.length > 0 ? (
          <span className="text-[12px] text-muted-foreground">
            {errors.length} required field{errors.length > 1 ? "s" : ""} still missing.
          </span>
        ) : null}
      </div>
    </div>
  );
}
