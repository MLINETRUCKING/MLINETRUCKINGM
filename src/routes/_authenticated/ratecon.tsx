import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { SiteHeader, SiteFooter, PageHeading } from "@/components/tms/Chrome";
import { DownloadDocLink } from "@/components/tms/PrintDoc";
import { selectClass } from "@/components/tms/RecordForm";
import { money, type Load } from "@/lib/tms/data";
import { useTms } from "@/lib/tms/store";
import { parseRateCon, RATECON_SCAN_ENABLED } from "@/lib/tms/ratecon.functions";

export const Route = createFileRoute("/_authenticated/ratecon")({
  head: () => ({
    meta: [
      { title: "Rate confirmations | M-LINE LINK OPERATION Operations Console" },
      {
        name: "description",
        content:
          "Enter the broker load number, rate and miles from a rate confirmation, attach the scanned sheet, and write the details straight onto the load record.",
      },
      {
        property: "og:title",
        content: "Rate confirmations | M-LINE LINK OPERATION Operations Console",
      },
      {
        property: "og:description",
        content: "Capture broker load number, rate, miles and the scanned rate confirmation.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RateConPage,
});

const MAX_BYTES = 3_000_000;

interface Draft {
  brokerLoadNumber: string;
  brokerName: string;
  brokerMc: string;
  rate: string;
  miles: string;
}

const draftOf = (l: Load | undefined): Draft => ({
  brokerLoadNumber: l?.brokerLoadNumber ?? "",
  brokerName: l?.brokerName ?? "",
  brokerMc: l?.brokerMc ?? "",
  rate: l?.rate ? String(l.rate) : "",
  miles: l?.miles ? String(l.miles) : "",
});

function RateConPage() {
  const { state, update, isOwner } = useTms();
  const { loads } = state;

  const [loadId, setLoadId] = useState("");
  const load = loads.find((l) => l.id === loadId);
  const [draft, setDraft] = useState<Draft>(draftOf(undefined));
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const readRateCon = useServerFn(parseRateCon);

  useEffect(() => {
    setDraft(draftOf(load));
    setNote("");
    setError("");
    // Only reset when a different load is chosen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadId]);

  const set = (k: keyof Draft, v: string) => setDraft((d) => ({ ...d, [k]: v }));

  function save() {
    if (!load) return;
    update("loads", load.id, {
      brokerLoadNumber: draft.brokerLoadNumber.trim(),
      brokerName: draft.brokerName.trim(),
      brokerMc: draft.brokerMc.trim(),
      rate: Number(draft.rate) || 0,
      miles: Number(draft.miles) || 0,
    });
    setNote("Saved onto the load record.");
    setError("");
  }

  function attach(file: File) {
    if (!load) return;
    if (file.size > MAX_BYTES) {
      setError("File is larger than 3 MB — scan at a lower resolution.");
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
      setNote("Scan attached to the load.");
    };
    reader.readAsDataURL(file);
  }

  async function readScan() {
    if (!load?.rateCon) return;
    setReading(true);
    setError("");
    setNote("");
    try {
      const found = await readRateCon({
        data: { dataUrl: load.rateCon.dataUrl, mimeType: load.rateCon.type },
      });
      const filled: string[] = [];
      const next = { ...draft };
      if (found.brokerLoadNumber) {
        next.brokerLoadNumber = found.brokerLoadNumber;
        filled.push("broker load #");
      }
      if (found.brokerName) {
        next.brokerName = found.brokerName;
        filled.push("broker");
      }
      if (found.brokerMc) {
        next.brokerMc = found.brokerMc;
        filled.push("MC");
      }
      if (found.rate) {
        next.rate = String(found.rate);
        filled.push("rate");
      }
      if (found.miles) {
        next.miles = String(found.miles);
        filled.push("miles");
      }
      if (!filled.length) {
        setError("Nothing readable was found — type the fields in by hand.");
        return;
      }
      setDraft(next);
      setNote(`Read ${filled.join(", ")} off the scan. Check it, then press Save to load.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that document.");
    } finally {
      setReading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6">
        <PageHeading
          title="Rate confirmations"
          note="Pick the load, type in what the broker sent or read it off the scan, then save it onto the load."
        />

        <section className="panel mt-4 px-3 py-3">
          <label className="block max-w-md text-[12px]">
            <span className="label block">Load</span>
            <select
              value={loadId}
              onChange={(e) => setLoadId(e.target.value)}
              className={`${selectClass} mt-1`}
            >
              <option value="">Select a load…</option>
              {loads.map((l) => (
                <option key={l.id} value={l.id}>
                  {(l.loadNumber || l.id) + " · " + l.client + " · " + l.origin + " → " + l.destination}
                </option>
              ))}
            </select>
          </label>
          {!loads.length ? (
            <p className="mt-2 text-[12px] text-muted-foreground">
              Book a load on the dispatch board first, then come back here.
            </p>
          ) : null}
        </section>

        {load ? (
          <>
            <section className="panel mt-4 px-3 py-3">
              <p className="label">Rate confirmation details</p>
              <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field
                  label="Broker load #"
                  value={draft.brokerLoadNumber}
                  onChange={(v) => set("brokerLoadNumber", v)}
                />
                <Field
                  label="Broker / shipper"
                  value={draft.brokerName}
                  onChange={(v) => set("brokerName", v)}
                />
                <Field label="Broker MC #" value={draft.brokerMc} onChange={(v) => set("brokerMc", v)} />
                <Field
                  label="Rate ($)"
                  type="number"
                  value={draft.rate}
                  onChange={(v) => set("rate", v)}
                />
                <Field
                  label="Miles"
                  type="number"
                  value={draft.miles}
                  onChange={(v) => set("miles", v)}
                />
                <div className="self-end text-[12px] text-muted-foreground">
                  Company load # {load.loadNumber || load.id} · currently {money(load.rate)} ·{" "}
                  {load.miles} mi
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3 text-[12px]">
                <button
                  type="button"
                  onClick={save}
                  disabled={!isOwner}
                  className="rounded-sm bg-primary px-3 py-1 font-medium text-primary-foreground disabled:opacity-60"
                >
                  Save to load
                </button>
                <DownloadDocLink href={`/print/ratecon/${load.id}`}>
                  Print rate confirmation to sign
                </DownloadDocLink>
                {note ? <span className="text-success">{note}</span> : null}
                {error ? <span className="text-destructive">{error}</span> : null}
              </div>
            </section>

            <section className="panel mt-4 px-3 py-3">
              <p className="label">Scanned document</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px]">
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
                      onClick={() => update("loads", load.id, { rateCon: undefined })}
                      className="rounded-sm border border-input px-2 py-0.5 hover:bg-muted"
                    >
                      Remove
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="rounded-sm border border-input px-2 py-0.5 hover:bg-muted"
                    >
                      Attach scan
                    </button>
                    <span className="text-muted-foreground">
                      Attach the scanned sheet (PDF or image) to keep it with the load.
                    </span>
                  </>
                )}
              </div>
              {load.rateCon?.type.startsWith("image/") ? (
                <img
                  src={load.rateCon.dataUrl}
                  alt={`Rate confirmation for load ${load.loadNumber || load.id}`}
                  className="mt-3 max-h-[520px] w-auto rounded-sm border border-border"
                />
              ) : null}
            </section>
          </>
        ) : null}
      </main>
      <SiteFooter />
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
