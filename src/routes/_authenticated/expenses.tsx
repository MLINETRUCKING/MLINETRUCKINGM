import { Fragment, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader, SiteFooter, PageHeading } from "@/components/tms/Chrome";
import {
  AddSection,
  EditPanel,
  RowButton,
  fieldNum,
  type FieldDef,
} from "@/components/tms/RecordForm";
import { FuelImport } from "@/components/tms/FuelImport";
import { STATES, money, type Expense, type ExpenseCategory } from "@/lib/tms/data";
import { nextId, today, useTms } from "@/lib/tms/store";

export const Route = createFileRoute("/_authenticated/expenses")({
  head: () => ({
    meta: [
      { title: "Expenses & fuel log | M-LINE LINK OPERATION Operations Console" },
      {
        name: "description",
        content:
          "Fuel purchases, tolls, repairs, insurance, and permits logged by truck and load, with cost per mile and profit per load.",
      },
      { property: "og:title", content: "Expenses & fuel log | M-LINE LINK OPERATION" },
      {
        property: "og:description",
        content: "Log fuel, tolls, repairs and permits by truck and load; track cost per mile.",
      },
    ],
  }),
  component: Expenses,
});

const CATEGORIES: ExpenseCategory[] = [
  "Fuel",
  "Tolls",
  "Repairs",
  "Insurance",
  "Permits",
  "Other",
];

function Expenses() {
  const { state, add, update, remove } = useTms();
  const [editing, setEditing] = useState("");
  const { expenses, trucks, loads, employees } = state;

  const expenseFields: FieldDef[] = [
    { name: "date", label: "Date", type: "date", required: true, defaultValue: today() },
    { name: "category", label: "Category", type: "select", required: true, options: CATEGORIES },
    { name: "amount", label: "Amount ($)", type: "number", step: "0.01", required: true },
    { name: "truckId", label: "Truck", type: "select", options: ["", ...trucks.map((t) => t.id)] },
    {
      name: "driver",
      label: "Driver",
      type: "select",
      options: ["", ...employees.map((e) => e.name)],
    },
    { name: "loadId", label: "Load", type: "select", options: ["", ...loads.map((l) => l.id)] },
    { name: "state", label: "State", type: "select", options: STATES },
    { name: "gallons", label: "Gallons (fuel only)", type: "number", step: "0.1" },
    { name: "vendor", label: "Vendor", span: 2 },
    { name: "note", label: "Note", span: 3 },
  ];

  const total = expenses.reduce((s, x) => s + x.amount, 0);
  const fuel = expenses.filter((x) => x.category === "Fuel");
  const gallons = fuel.reduce((s, x) => s + x.gallons, 0);
  const fuelSpend = fuel.reduce((s, x) => s + x.amount, 0);
  const miles = loads.reduce((s, l) => s + l.miles, 0);
  const revenue = loads.reduce((s, l) => s + l.rate, 0);

  const byCategory = CATEGORIES.map((c) => ({
    category: c,
    amount: expenses.filter((x) => x.category === c).reduce((s, x) => s + x.amount, 0),
  })).filter((r) => r.amount > 0);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <PageHeading
          title="Expenses & fuel log"
          note={`${expenses.length} entries recorded. Every entry feeds cost per mile, IFTA, and profitability.`}
        />

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Total expenses" value={money(total)} note="All categories" />
          <Stat
            label="Cost per mile"
            value={miles ? money(total / miles) : "—"}
            note={`${miles.toLocaleString()} miles run`}
          />
          <Stat
            label="Avg fuel price"
            value={gallons ? money(fuelSpend / gallons) : "—"}
            note={`${gallons.toFixed(1)} gal purchased`}
          />
          <Stat
            label="Net after expenses"
            value={money(revenue - total)}
            note={`${money(revenue)} revenue`}
          />
        </div>

        <div className="mt-4 flex flex-wrap items-start gap-2">
          <FuelImport />
        </div>

        <div className="mt-2">
          <AddSection
            buttonLabel="Add expense"
            submitLabel="Save expense"
            fields={expenseFields}
            onSubmit={(v) => {
              const row: Expense = {
                id: nextId("X-", expenses, 500),
                date: v.date,
                category: (v.category as ExpenseCategory) || "Other",
                truckId: v.truckId,
                loadId: v.loadId,
                state: v.state || "OH",
                vendor: v.vendor,
                gallons: fieldNum(v.gallons),
                amount: fieldNum(v.amount),
                note: v.note,
                driver: v.driver,
              };
              add("expenses", row);
            }}
          />
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
          <div className="panel overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-border bg-subtle text-left">
                  <th className="px-3 py-2 font-medium">Date</th>
                  <th className="px-3 py-2 font-medium">Category</th>
                  <th className="px-3 py-2 font-medium">Vendor</th>
                  <th className="px-3 py-2 font-medium">Driver</th>
                  <th className="px-3 py-2 font-medium">Truck</th>
                  <th className="px-3 py-2 font-medium">Load</th>
                  <th className="px-3 py-2 font-medium">State</th>
                  <th className="px-3 py-2 text-right font-medium">Gallons</th>
                  <th className="px-3 py-2 text-right font-medium">Amount</th>
                  <th className="px-3 py-2 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((x) => (
                  <Fragment key={x.id}>
                  <tr className="border-b border-border last:border-0">
                    <td className="num px-3 py-2">{x.date}</td>
                    <td className="px-3 py-2">{x.category}</td>
                    <td className="px-3 py-2 text-muted-foreground">
                      {x.vendor || "—"}
                      {x.note ? <span className="block text-[12px]">{x.note}</span> : null}
                    </td>
                    <td className="px-3 py-2">{x.driver || "—"}</td>
                    <td className="num px-3 py-2">{x.truckId || "—"}</td>
                    <td className="num px-3 py-2">{x.loadId || "—"}</td>
                    <td className="num px-3 py-2">{x.state}</td>
                    <td className="num px-3 py-2 text-right">
                      {x.gallons ? x.gallons.toFixed(1) : "—"}
                    </td>
                    <td className="num px-3 py-2 text-right">{money(x.amount)}</td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1.5">
                        <RowButton
                          tone="edit"
                          onClick={() => setEditing(editing === x.id ? "" : x.id)}
                        >
                          {editing === x.id ? "Close" : "Edit"}
                        </RowButton>
                        <RowButton tone="danger" onClick={() => remove("expenses", x.id)}>
                          Delete
                        </RowButton>
                      </div>
                    </td>
                  </tr>
                  {editing === x.id ? (
                    <tr className="border-b border-border">
                      <td colSpan={10} className="p-0">
                        <EditPanel
                          title="Edit expense"
                          fields={expenseFields}
                          record={x as unknown as Record<string, unknown>}
                          onCancel={() => setEditing("")}
                          onSave={(v) => {
                            update("expenses", x.id, {
                              date: v.date,
                              category: (v.category as ExpenseCategory) || "Other",
                              truckId: v.truckId,
                              loadId: v.loadId,
                              state: v.state || "OH",
                              vendor: v.vendor,
                              gallons: fieldNum(v.gallons),
                              amount: fieldNum(v.amount),
                              note: v.note,
                              driver: v.driver,
                            });
                            setEditing("");
                          }}
                        />
                      </td>
                    </tr>
                  ) : null}
                  </Fragment>
                ))}
                {expenses.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-3 py-6 text-center text-muted-foreground">
                      No expenses logged yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <section>
            <h2 className="label">By category</h2>
            <ul className="panel mt-2 divide-y divide-border">
              {byCategory.map((r) => (
                <li key={r.category} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                  <span className="flex-1">{r.category}</span>
                  <span className="num">{money(r.amount)}</span>
                  <span className="num w-12 text-right text-muted-foreground">
                    {total ? `${Math.round((r.amount / total) * 100)}%` : "—"}
                  </span>
                </li>
              ))}
              {byCategory.length === 0 ? (
                <li className="px-3 py-4 text-center text-[13px] text-muted-foreground">
                  Nothing recorded.
                </li>
              ) : null}
            </ul>
          </section>
        </div>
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
