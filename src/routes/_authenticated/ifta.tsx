import { createFileRoute, Link } from "@tanstack/react-router";
import { Fragment, useState } from "react";
import { SiteHeader, SiteFooter, PageHeading } from "@/components/tms/Chrome";
import {
  AddSection,
  EditPanel,
  RowButton,
  fieldNum,
  type FieldDef,
} from "@/components/tms/RecordForm";
import { IFTA_RATES, MPG_TARGET, STATES, money, type IftaEntry } from "@/lib/tms/data";
import { computeIfta } from "@/lib/tms/ifta";
import { nextId, useTms } from "@/lib/tms/store";

export const Route = createFileRoute("/_authenticated/ifta")({
  head: () => ({
    meta: [
      { title: "IFTA reporting | M-LINE LINK OPERATION Operations Console" },
      {
        name: "description",
        content:
          "Quarterly IFTA worksheet: miles and tax-paid gallons by jurisdiction, taxable gallons at fleet MPG, and net tax due or credit by state.",
      },
      { property: "og:title", content: "IFTA reporting | M-LINE LINK OPERATION" },
      {
        property: "og:description",
        content: "Quarterly miles and gallons by state with net IFTA tax due or credit.",
      },
    ],
  }),
  component: Ifta,
});

const iftaFields = (quarter: string): FieldDef[] => [
  { name: "quarter", label: "Quarter", required: true, defaultValue: quarter },
  { name: "state", label: "Jurisdiction", type: "select", required: true, options: STATES },
  { name: "miles", label: "Miles", type: "number", required: true },
  { name: "taxPaidGallons", label: "Tax-paid gallons", type: "number", step: "0.1" },
];

function Ifta() {
  const { state, add, update, remove } = useTms();
  const [editing, setEditing] = useState("");
  const quarters = Array.from(new Set(state.ifta.map((r) => r.quarter))).sort().reverse();
  const [quarter, setQuarter] = useState(quarters[0] ?? "2026-Q3");
  const rows = state.ifta.filter((r) => r.quarter === quarter);
  const { lines, totalMiles, totalGallons, fleetMpg, netDue } = computeIfta(rows, MPG_TARGET);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <PageHeading
          title="IFTA reporting"
          note="Enter miles run and tax-paid gallons purchased per jurisdiction. Taxable gallons are computed at your fleet MPG."
          action={
            <Link
              to="/print/ifta/$quarter"
              params={{ quarter }}
              className="rounded-sm border border-input px-3 py-1.5 text-[13px] hover:bg-muted"
            >
              Print worksheet
            </Link>
          }
        />

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="label">Quarter</span>
          <select
            value={quarter}
            onChange={(e) => setQuarter(e.target.value)}
            className="rounded-sm border border-input bg-card px-2 py-1.5 text-[13px]"
          >
            {(quarters.includes(quarter) ? quarters : [quarter, ...quarters]).map((q) => (
              <option key={q} value={q}>
                {q}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Total miles" value={totalMiles.toLocaleString()} note={quarter} />
          <Stat label="Tax-paid gallons" value={totalGallons.toFixed(1)} note="From fuel receipts" />
          <Stat label="Fleet MPG" value={fleetMpg.toFixed(2)} note={`Target ${MPG_TARGET}`} />
          <Stat
            label={netDue >= 0 ? "Net tax due" : "Net credit"}
            value={money(Math.abs(netDue))}
            note="All jurisdictions"
          />
        </div>

        <div className="mt-4">
          <AddSection
            buttonLabel="Add jurisdiction line"
            submitLabel="Save line"
            fields={iftaFields(quarter)}
            onSubmit={(v) => {
              const row: IftaEntry = {
                id: nextId("I-", state.ifta, 0),
                quarter: v.quarter,
                state: v.state,
                miles: fieldNum(v.miles),
                taxPaidGallons: fieldNum(v.taxPaidGallons),
              };
              add("ifta", row);
              setQuarter(v.quarter);
            }}
          />
        </div>

        <div className="panel mt-4 overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-border bg-subtle text-left">
                <th className="px-3 py-2 font-medium">Jurisdiction</th>
                <th className="px-3 py-2 text-right font-medium">Miles</th>
                <th className="px-3 py-2 text-right font-medium">Taxable gallons</th>
                <th className="px-3 py-2 text-right font-medium">Tax-paid gallons</th>
                <th className="px-3 py-2 text-right font-medium">Net gallons</th>
                <th className="px-3 py-2 text-right font-medium">Rate</th>
                <th className="px-3 py-2 text-right font-medium">Tax due / (credit)</th>
                <th className="px-3 py-2 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <Fragment key={l.id}>
                <tr className="border-b border-border last:border-0">
                  <td className="num px-3 py-2">{l.state}</td>
                  <td className="num px-3 py-2 text-right">{l.miles.toLocaleString()}</td>
                  <td className="num px-3 py-2 text-right">{l.taxable.toFixed(1)}</td>
                  <td className="num px-3 py-2 text-right">{l.taxPaidGallons.toFixed(1)}</td>
                  <td className="num px-3 py-2 text-right">
                    {(l.taxable - l.taxPaidGallons).toFixed(1)}
                  </td>
                  <td className="num px-3 py-2 text-right">${l.rate.toFixed(3)}</td>
                  <td className="num px-3 py-2 text-right">
                    {l.net < 0 ? `(${money(Math.abs(l.net))})` : money(l.net)}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1.5">
                      <RowButton
                        tone="edit"
                        onClick={() => setEditing(editing === l.id ? "" : l.id)}
                      >
                        {editing === l.id ? "Close" : "Edit"}
                      </RowButton>
                      <RowButton tone="danger" onClick={() => remove("ifta", l.id)}>
                        Delete
                      </RowButton>
                    </div>
                  </td>
                </tr>
                {editing === l.id ? (
                  <tr className="border-b border-border">
                    <td colSpan={8} className="p-0">
                      <EditPanel
                        title={`Edit ${l.state} line`}
                        fields={iftaFields(quarter)}
                        record={
                          (state.ifta.find((r) => r.id === l.id) ?? {}) as unknown as Record<
                            string,
                            unknown
                          >
                        }
                        onCancel={() => setEditing("")}
                        onSave={(v) => {
                          update("ifta", l.id, {
                            quarter: v.quarter,
                            state: v.state,
                            miles: fieldNum(v.miles),
                            taxPaidGallons: fieldNum(v.taxPaidGallons),
                          });
                          setEditing("");
                        }}
                      />
                    </td>
                  </tr>
                ) : null}
                </Fragment>
              ))}
              {lines.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-muted-foreground">
                    No jurisdiction lines for {quarter}.
                  </td>
                </tr>
              ) : null}
            </tbody>
            <tfoot>
              <tr className="bg-subtle">
                <td className="px-3 py-2 font-medium">Total</td>
                <td className="num px-3 py-2 text-right font-medium">
                  {totalMiles.toLocaleString()}
                </td>
                <td className="num px-3 py-2 text-right font-medium">
                  {lines.reduce((s, l) => s + l.taxable, 0).toFixed(1)}
                </td>
                <td className="num px-3 py-2 text-right font-medium">{totalGallons.toFixed(1)}</td>
                <td colSpan={2}></td>
                <td className="num px-3 py-2 text-right font-medium">
                  {netDue < 0 ? `(${money(Math.abs(netDue))})` : money(netDue)}
                </td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>

        <p className="mt-3 text-[12px] text-muted-foreground">
          Rates are reference diesel rates per gallon and should be checked against the current
          IFTA rate sheet before filing.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="panel px-4 py-3">
      <p className="label">{label}</p>
      <p className="num mt-1 text-2xl font-medium">{value}</p>
      {note ? <p className="mt-0.5 text-[12px] text-muted-foreground">{note}</p> : null}
    </div>
  );
}
