import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { selectClass } from "@/components/tms/RecordForm";
import type { Load } from "@/lib/tms/data";
import { useTms } from "@/lib/tms/store";
import { parseRateCon, RATECON_SCAN_ENABLED } from "@/lib/tms/ratecon.functions";

/** Company number primary, broker number underneath in smaller grey text. */
export function LoadNumberCell({ load }: { load: Load }) {
  return (
    <div className="leading-tight">
      <span className="num block text-[13px] font-bold">{load.loadNumber || load.id}</span>
      {load.brokerLoadNumber ? (
        <span className="num block text-[11px] text-muted-foreground">
          Broker #{load.brokerLoadNumber}
        </span>
      ) : null}
      {load.brokerName ? (
        <span className="block text-[11px] text-muted-foreground">{load.brokerName}</span>
      ) : null}
    </div>
  );
}

const MAX_BYTES = 3_000_000;

/** Inline editor for load references and the rate confirmation attachment. */
export function LoadRefsPanel({ load }: { load: Load }) {
  const { update } = useTms();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [readNote, setReadNote] = useState("");
  const readRateCon = useServerFn(parseRateCon);

  async function readScan() {
    if (!load.rateCon) return;
    setReading(true);
    setError("");
    setReadNote("");
    try {
      const found = await readRateCon({
        data: { dataUrl: load.rateCon.dataUrl, mimeType: load.rateCon.type },
      });
      const patch: Partial<Load> = {};
      const filled: string[] = [];
      if (found.brokerLoadNumber) {
        patch.brokerLoadNumber = found.brokerLoadNumber;
        filled.push(`broker load #${found.brokerLoadNumber}`);
      }
      if (found.brokerName) {
        patch.brokerName = found.brokerName;
        filled.push(found.brokerName);
      }
      if (found.brokerMc) {
        patch.brokerMc = found.brokerMc;
        filled.push(`MC ${found.brokerMc}`);
      }
      if (found.rate) {
        patch.rate = found.rate;
        filled.push(`rate $${found.rate.toLocaleString()}`);
      }
      if (found.miles) {
        patch.miles = found.miles;
        filled.push(`${found.miles} miles`);
      }
      if (!filled.length) {
        setError("Nothing readable was found — enter the fields by hand.");
      } else {
        update("loads", load.id, patch);
        setReadNote(`Filled in ${filled.join(", ")}. Check them against the sheet.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that document.");
    } finally {
      setReading(false);
    }
  }

  function attach(file: File) {
    if (file.size > MAX_BYTES) {
      setError("File is larger than 3 MB — scan at a lower resolution or save as PDF.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      update("loads", load.id, {
        rateCon: {
          name: file.name,
          type: file.type,
          size: file.size,
          addedOn: new Date().toISOString().slice(0, 10),
          dataUrl: String(reader.result),
        },
      });
      setError("");
    };
    reader.readAsDataURL(file);
  }

  return (
    <div className="bg-subtle px-3 py-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field
          label="Company load #"
          value={load.loadNumber ?? load.id}
          onChange={(v) => update("loads", load.id, { loadNumber: v })}
        />
        <Field
          label="Broker load # (rate con)"
          value={load.brokerLoadNumber ?? ""}
          onChange={(v) => update("loads", load.id, { brokerLoadNumber: v })}
        />
        <Field
          label="Broker / shipper"
          value={load.brokerName ?? ""}
          onChange={(v) => update("loads", load.id, { brokerName: v })}
        />
        <Field
          label="Broker MC #"
          value={load.brokerMc ?? ""}
          onChange={(v) => update("loads", load.id, { brokerMc: v })}
        />
        <Field
          label="Fuel surcharge ($)"
          type="number"
          value={String(load.fuelSurcharge ?? "")}
          onChange={(v) => update("loads", load.id, { fuelSurcharge: Number(v) || 0 })}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3 text-[12px]">
        <span className="label">Rate confirmation</span>
        {load.rateCon ? (
          <>
            <a
              href={load.rateCon.dataUrl}
              download={load.rateCon.name}
              className="rounded-sm border border-input px-2 py-0.5 hover:bg-muted"
            >
              {load.rateCon.name}
            </a>
            <span className="text-muted-foreground">
              added {load.rateCon.addedOn} · {(load.rateCon.size / 1024).toFixed(0)} KB
            </span>
            {RATECON_SCAN_ENABLED ? (
              <button
                type="button"
                disabled={reading}
                onClick={readScan}
                className="rounded-sm border border-[#2f8f5b] bg-[#e9f6ef] px-2 py-0.5 font-medium text-success hover:bg-[#daf0e5] disabled:opacity-60"
              >
                {reading ? "Reading…" : "Read fields from scan"}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                update("loads", load.id, { rateCon: undefined });
                setReadNote("");
                setError("");
              }}
              className="rounded-sm border border-input px-2 py-0.5 hover:bg-muted"
            >
              Remove
            </button>
          </>
        ) : (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf,image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) attach(f);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="rounded-sm border border-input px-2 py-0.5 hover:bg-muted"
            >
              Attach rate confirmation
            </button>
            <span className="text-muted-foreground">
              Attach the rate confirmation (PDF or image) to keep it with the load.
            </span>
          </>
        )}
        {readNote ? <span className="text-success">{readNote}</span> : null}
        {error ? <span className="text-destructive">{error}</span> : null}
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
}) {
  return (
    <label className="block text-[12px]">
      <span className="label block">{label}</span>
      <input
        type={type}
        step={type === "number" ? "0.01" : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${selectClass} mt-1 ${type === "number" ? "num" : ""}`}
      />
    </label>
  );
}
