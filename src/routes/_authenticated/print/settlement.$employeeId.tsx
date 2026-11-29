import { createFileRoute, notFound } from "@tanstack/react-router";
import { PrintSheet, PrintToolbar, tdStyle, thStyle } from "@/components/tms/PrintDoc";
import { money } from "@/lib/tms/data";
import { useTms } from "@/lib/tms/store";

export const Route = createFileRoute("/_authenticated/print/settlement/$employeeId")({
  head: () => ({
    meta: [
      { title: "Printable settlement statement | M-LINE LINK OPERATION" },
      {
        name: "description",
        content:
          "Print-friendly weekly driver settlement and pay stub listing loads run, miles, gross pay, deductions, and net pay.",
      },
      { property: "og:title", content: "Printable settlement statement | M-LINE LINK OPERATION" },
      {
        property: "og:description",
        content: "Weekly driver settlement listing loads, miles, deductions, and net pay.",
      },
    ],
  }),
  component: SettlementDoc,
});

function SettlementDoc() {
  const { employeeId } = Route.useParams();
  const { state } = useTms();
  const emp = state.employees.find((e) => e.id === employeeId);
  if (!emp) throw notFound();

  const runs = state.loads.filter((l) => l.driver === emp.name);
  const lines = runs.map((l) => ({
    load: l,
    pay:
      emp.payType === "Percentage"
        ? Math.round(l.rate * emp.payRate * 100) / 100
        : emp.payType === "Per mile"
          ? Math.round(l.miles * emp.payRate * 100) / 100
          : 0,
  }));

  const hourly = emp.payType === "Hourly" ? emp.payRate * 40 : 0;
  const gross = lines.reduce((s, x) => s + x.pay, 0) + hourly;
  const deductions = [
    { label: "Federal & state withholding (est.)", amount: Math.round(gross * 0.14 * 100) / 100 },
    { label: "Occupational accident insurance", amount: 42.5 },
  ];
  const totalDeductions = deductions.reduce((s, d) => s + d.amount, 0);
  const net = gross - totalDeductions;

  return (
    <>
      <PrintToolbar backTo="/employees" backLabel="Back to employees" />
      <PrintSheet
        docTitle="Settlement statement"
        docMeta={[
          { label: "Statement #", value: `ST-${emp.id.replace("E-", "")}-0823` },
          { label: "Week ending", value: "2026-08-23" },
          { label: "Pay date", value: "2026-08-26" },
        ]}
      >
        <section className="mt-5 grid grid-cols-2 gap-8">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Paid to</p>
            <p className="mt-1 font-medium">{emp.name}</p>
            <p>{emp.role}</p>
            <p>Employee {emp.id} · CDL {emp.cdl}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Pay basis</p>
            <p className="mt-1">
              {emp.payType === "Percentage"
                ? `${Math.round(emp.payRate * 100)}% of line haul revenue`
                : emp.payType === "Per mile"
                  ? `${money(emp.payRate)} per loaded mile`
                  : `${money(emp.payRate)} per hour`}
            </p>
            <p>Hired {emp.hiredOn}</p>
            <p>Status: {emp.status}</p>
          </div>
        </section>

        <table className="mt-6 w-full">
          <thead>
            <tr>
              <th className={thStyle}>Load</th>
              <th className={thStyle}>Lane</th>
              <th className={`${thStyle} text-right`}>Miles</th>
              <th className={`${thStyle} text-right`}>Load revenue</th>
              <th className={`${thStyle} text-right`}>Driver pay</th>
            </tr>
          </thead>
          <tbody>
            {lines.map(({ load, pay }) => (
              <tr key={load.id}>
                <td className={`${tdStyle} num`}>{load.id}</td>
                <td className={tdStyle}>
                  {load.origin} → {load.destination}
                  <span className="block text-[11px]">Delivered {load.delivery}</span>
                </td>
                <td className={`${tdStyle} num text-right`}>{load.miles}</td>
                <td className={`${tdStyle} num text-right`}>{money(load.rate)}</td>
                <td className={`${tdStyle} num text-right`}>{money(pay)}</td>
              </tr>
            ))}
            {hourly > 0 ? (
              <tr>
                <td className={tdStyle} colSpan={2}>
                  Office hours — 40.0 hrs @ {money(emp.payRate)}
                </td>
                <td className={`${tdStyle} num text-right`}>—</td>
                <td className={`${tdStyle} num text-right`}>—</td>
                <td className={`${tdStyle} num text-right`}>{money(hourly)}</td>
              </tr>
            ) : null}
            {lines.length === 0 && hourly === 0 ? (
              <tr>
                <td className={tdStyle} colSpan={5}>
                  No paid activity recorded for this period.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>

        <section className="mt-6 grid grid-cols-2 gap-10">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide">Deductions</p>
            <table className="mt-1 w-full">
              <tbody>
                {deductions.map((d) => (
                  <tr key={d.label}>
                    <td className="py-0.5">{d.label}</td>
                    <td className="num py-0.5 text-right">{money(d.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <table className="w-full">
              <tbody>
                <tr>
                  <td className="py-0.5">Gross pay</td>
                  <td className="num py-0.5 text-right">{money(gross)}</td>
                </tr>
                <tr>
                  <td className="py-0.5">Total deductions</td>
                  <td className="num py-0.5 text-right">({money(totalDeductions)})</td>
                </tr>
                <tr>
                  <td className="border-t border-foreground/70 py-1 font-semibold">Net pay</td>
                  <td className="num border-t border-foreground/70 py-1 text-right font-semibold">
                    {money(net)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <div className="mt-10 grid grid-cols-2 gap-10 text-[12px]">
          <div className="border-t border-foreground/60 pt-1">Employee signature</div>
          <div className="border-t border-foreground/60 pt-1">Date</div>
        </div>
      </PrintSheet>
    </>
  );
}
