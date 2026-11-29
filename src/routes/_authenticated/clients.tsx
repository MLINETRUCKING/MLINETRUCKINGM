import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DocDownload } from "@/components/tms/DocGuard";
import { SiteHeader, SiteFooter, PageHeading } from "@/components/tms/Chrome";
import {
  AddSection,
  EditPanel,
  RowButton,
  fieldNum,
  type FieldDef,
} from "@/components/tms/RecordForm";
import { money, type Client } from "@/lib/tms/data";
import { nextId, useTms } from "@/lib/tms/store";

const clientFields: FieldDef[] = [
  { name: "name", label: "Company name", required: true, span: 2 },
  { name: "contact", label: "Billing contact" },
  { name: "phone", label: "Phone" },
  { name: "email", label: "Email" },
  {
    name: "terms",
    label: "Terms",
    type: "select",
    options: ["Net 15", "Net 30", "Net 45", "Quick pay"],
  },
  { name: "address", label: "Billing address", span: 3 },
  { name: "openBalance", label: "Opening balance ($)", type: "number", step: "0.01" },
];

export const Route = createFileRoute("/_authenticated/clients")({
  head: () => ({
    meta: [
      { title: "Clients | M-LINE LINK OPERATION Operations Console" },
      {
        name: "description",
        content:
          "Customer accounts with billing contacts, payment terms, open balances, load history, and printable invoices.",
      },
      { property: "og:title", content: "Clients | M-LINE LINK OPERATION Operations Console" },
      {
        property: "og:description",
        content: "Customer accounts, payment terms, open balances, and printable invoices.",
      },
    ],
  }),
  component: Clients,
});

function Clients() {
  const { state, add, update, remove } = useTms();
  const [editing, setEditing] = useState("");
  const { clients, loads } = state;

  const unpaid = (name: string) =>
    loads
      .filter((l) => l.client === name && l.invoiceStatus !== "Paid" && l.status !== "Booked")
      .reduce((s, l) => s + l.rate, 0);

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <PageHeading
          title="Clients"
          note={`${clients.length} accounts · ${money(clients.reduce((s, c) => s + unpaid(c.name), 0))} outstanding across all customers`}
        />

        <div className="mt-4">
          <AddSection
            buttonLabel="Add client"
            submitLabel="Save client"
            fields={clientFields}
            onSubmit={(v) => {
              const row: Client = {
                id: nextId("C-", clients, 100),
                name: v.name,
                contact: v.contact,
                phone: v.phone,
                email: v.email,
                address: v.address,
                terms: v.terms || "Net 30",
                openBalance: fieldNum(v.openBalance),
              };
              add("clients", row);
            }}
          />
        </div>

        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {clients.map((c) => {
            const billable = loads.filter(
              (l) => l.client === c.name && l.status !== "Booked" && l.status !== "In transit",
            );
            return (
              <section key={c.id} className="panel px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[14px] font-semibold">{c.name}</h2>
                    <p className="text-[12px] text-muted-foreground">
                      {c.id} · {c.terms}
                    </p>
                  </div>
                  <p className="num text-right text-[13px]">
                    {money(unpaid(c.name) + c.openBalance)}
                    <span className="label block">Open balance</span>
                  </p>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-[12px]">
                  <div>
                    <dt className="label">Contact</dt>
                    <dd>{c.contact || "—"}</dd>
                  </div>
                  <div>
                    <dt className="label">Phone</dt>
                    <dd className="num">{c.phone || "—"}</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="label">Billing address</dt>
                    <dd>{c.address || "—"}</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="label">Email</dt>
                    <dd>{c.email || "—"}</dd>
                  </div>
                </dl>
                {billable.length > 0 ? (
                  <div className="mt-3 border-t border-border pt-2">
                    <p className="label">Billing documents</p>
                    <ul className="mt-1 space-y-1.5">
                      {billable.map((l) => {
                        const inv = l.invoiceStatus ?? "Not invoiced";
                        return (
                          <li key={l.id} className="flex flex-wrap items-center gap-1.5 text-[12px]">
                            <span className="num">
                              {l.id} · {money(l.rate)}
                            </span>
                            <span className="rounded-sm border border-border px-1.5 py-0.5 text-[11px] text-muted-foreground">
                              {inv}
                            </span>
                            <DocDownload load={l} kind="invoice" label="Download invoice" />
                            <DocDownload
                              load={l}
                              kind="receipt"
                              label={inv === "Paid" ? "Download receipt" : "Download statement"}
                            />
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border pt-2">
                  <RowButton
                    tone="edit"
                    onClick={() => setEditing(editing === c.id ? "" : c.id)}
                  >
                    {editing === c.id ? "Close" : "Edit client"}
                  </RowButton>
                  <RowButton tone="danger" onClick={() => remove("clients", c.id)}>
                    Remove client
                  </RowButton>
                </div>
                {editing === c.id ? (
                  <div className="mt-2">
                    <EditPanel
                      title={`Edit ${c.name}`}
                      fields={clientFields}
                      record={c as unknown as Record<string, unknown>}
                      onCancel={() => setEditing("")}
                      onSave={(v) => {
                        update("clients", c.id, {
                          name: v.name || c.name,
                          contact: v.contact,
                          phone: v.phone,
                          email: v.email,
                          address: v.address,
                          terms: v.terms || "Net 30",
                          openBalance: fieldNum(v.openBalance),
                        });
                        if (v.name && v.name !== c.name) {
                          loads
                            .filter((l) => l.client === c.name)
                            .forEach((l) => update("loads", l.id, { client: v.name }));
                        }
                        setEditing("");
                      }}
                    />
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
