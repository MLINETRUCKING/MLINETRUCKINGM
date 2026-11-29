import { Fragment, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader, SiteFooter, PageHeading } from "@/components/tms/Chrome";
import {
  AddSection,
  EditPanel,
  RowButton,
  fieldNum,
  type FieldDef,
} from "@/components/tms/RecordForm";
import { DriverPaySetup } from "@/components/tms/DriverPaySetup";
import { money, type Employee } from "@/lib/tms/data";
import { driverTypeOf, payMathLabel } from "@/lib/tms/pay";
import { nextId, today, useTms } from "@/lib/tms/store";

export const Route = createFileRoute("/_authenticated/employees")({
  head: () => ({
    meta: [
      { title: "Employees | M-LINE LINK OPERATION Operations Console" },
      {
        name: "description",
        content:
          "Driver and staff roster with CDL numbers, pay basis, hire dates, and printable weekly settlements.",
      },
      { property: "og:title", content: "Employees | M-LINE LINK OPERATION Operations Console" },
      {
        property: "og:description",
        content: "Driver roster, pay basis, and printable weekly settlements.",
      },
    ],
  }),
  component: Employees,
});

const payLabel = (e: Employee) =>
  e.payType === "Percentage"
    ? `${Math.round(e.payRate * 100)}% of line haul`
    : e.payType === "Per mile"
      ? `${money(e.payRate)} / mi`
      : `${money(e.payRate)} / hr`;

const employeeFields = (): FieldDef[] => [
  { name: "name", label: "Name", required: true },
  { name: "role", label: "Role", defaultValue: "Company Driver" },
  { name: "cdl", label: "CDL #" },
  { name: "phone", label: "Phone" },
  {
    name: "driverType",
    label: "Driver type",
    type: "select",
    options: ["Company driver", "Owner operator"],
  },
  {
    name: "percent",
    label: "Percent (O/O: your 10–12%, company driver: their 20–30%)",
    type: "number",
    step: "0.5",
  },
  {
    name: "percentBasis",
    label: "Percent calculates on",
    type: "select",
    options: ["gross", "linehaul"],
  },
  {
    name: "payFrequency",
    label: "Pay frequency",
    type: "select",
    options: ["Weekly", "Biweekly"],
  },
  {
    name: "payType",
    label: "Pay type",
    type: "select",
    options: ["Per mile", "Percentage", "Hourly"],
  },
  {
    name: "payRate",
    label: "Pay rate (0.62 = $/mi, 0.30 = 30%)",
    type: "number",
    step: "0.01",
    required: true,
  },
  { name: "hiredOn", label: "Hired on", type: "date", defaultValue: today() },
  { name: "status", label: "Status", type: "select", options: ["Active", "On leave"] },
];

function Employees() {
  const { state, add, update, remove } = useTms();
  const [openPay, setOpenPay] = useState("");
  const [editing, setEditing] = useState("");
  const { employees, loads } = state;

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <PageHeading
          title="Employees"
          note={`${employees.length} on payroll. Settlements run weekly, Sunday close.`}
        />

        <div className="mt-4">
          <AddSection
            buttonLabel="Add employee"
            submitLabel="Save employee"
            fields={employeeFields()}
            onSubmit={(v) => {
              const row: Employee = {
                id: nextId("E-", employees, 0),
                name: v.name,
                role: v.role || "Company Driver",
                cdl: v.cdl || "—",
                phone: v.phone,
                payType: (v.payType as Employee["payType"]) || "Per mile",
                payRate: fieldNum(v.payRate),
                hiredOn: v.hiredOn,
                status: (v.status as Employee["status"]) || "Active",
                driverType: (v.driverType as Employee["driverType"]) || "Company driver",
                percent: fieldNum(v.percent),
                percentBasis: (v.percentBasis as Employee["percentBasis"]) || "gross",
                payFrequency: (v.payFrequency as Employee["payFrequency"]) || "Weekly",
                fixedDeductions: [],
              };
              add("employees", row);
            }}
          />
        </div>

        <div className="panel mt-4 overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-border bg-subtle text-left">
                <th className="px-3 py-2 font-medium">ID</th>
                <th className="px-3 py-2 font-medium">Name</th>
                <th className="px-3 py-2 font-medium">Role</th>
                <th className="px-3 py-2 font-medium">CDL</th>
                <th className="px-3 py-2 font-medium">Phone</th>
                <th className="px-3 py-2 font-medium">Type</th>
                <th className="px-3 py-2 font-medium">Pay basis</th>
                <th className="px-3 py-2 text-right font-medium">Loads</th>
                <th className="px-3 py-2 font-medium">Hired</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Settlement</th>
                <th className="px-3 py-2 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {employees.map((e) => (
                <Fragment key={e.id}>
                <tr className="border-b border-border last:border-0">
                  <td className="num px-3 py-2">{e.id}</td>
                  <td className="px-3 py-2">{e.name}</td>
                  <td className="px-3 py-2">{e.role}</td>
                  <td className="num px-3 py-2 text-muted-foreground">{e.cdl}</td>
                  <td className="num px-3 py-2">{e.phone}</td>
                  <td className="px-3 py-2">{driverTypeOf(e)}</td>
                  <td className="px-3 py-2">
                    {e.percent ? payMathLabel(e) : payLabel(e)}
                    <span className="block text-[11px] text-muted-foreground">
                      {e.payFrequency ?? "Weekly"}
                    </span>
                  </td>
                  <td className="num px-3 py-2 text-right">
                    {loads.filter((l) => l.driver === e.name).length}
                  </td>
                  <td className="px-3 py-2">{e.hiredOn}</td>
                  <td className="px-3 py-2">
                    <select
                      value={e.status}
                      onChange={(ev) =>
                        update("employees", e.id, {
                          status: ev.target.value as Employee["status"],
                        })
                      }
                      className="rounded-sm border border-input bg-card px-2 py-1 text-[12px]"
                    >
                      {["Active", "On leave"].map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <Link
                      to="/print/settlement/$employeeId"
                      params={{ employeeId: e.id }}
                      className="rounded-sm border border-input px-2 py-0.5 text-[12px] hover:bg-muted"
                    >
                      Print
                    </Link>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1.5">
                      <RowButton
                        tone="edit"
                        onClick={() => {
                          setEditing(editing === e.id ? "" : e.id);
                          setOpenPay("");
                        }}
                      >
                        {editing === e.id ? "Close" : "Edit details"}
                      </RowButton>
                      <RowButton
                        tone="go"
                        onClick={() => {
                          setOpenPay(openPay === e.id ? "" : e.id);
                          setEditing("");
                        }}
                      >
                        {openPay === e.id ? "Close" : "Edit pay"}
                      </RowButton>
                      <RowButton tone="danger" onClick={() => remove("employees", e.id)}>
                        Delete
                      </RowButton>
                    </div>
                  </td>
                </tr>
                {editing === e.id ? (
                  <tr className="border-b border-border">
                    <td colSpan={12} className="p-0">
                      <EditPanel
                        title={`Edit ${e.name}`}
                        fields={employeeFields()}
                        record={e as unknown as Record<string, unknown>}
                        onCancel={() => setEditing("")}
                        onSave={(v) => {
                          update("employees", e.id, {
                            name: v.name || e.name,
                            role: v.role,
                            cdl: v.cdl || "—",
                            phone: v.phone,
                            payType: (v.payType as Employee["payType"]) || e.payType,
                            payRate: fieldNum(v.payRate),
                            hiredOn: v.hiredOn,
                            status: (v.status as Employee["status"]) || "Active",
                            driverType: (v.driverType as Employee["driverType"]) || "Company driver",
                            percent: fieldNum(v.percent),
                            percentBasis: (v.percentBasis as Employee["percentBasis"]) || "gross",
                            payFrequency: (v.payFrequency as Employee["payFrequency"]) || "Weekly",
                          });
                          if (v.name && v.name !== e.name) {
                            loads
                              .filter((l) => l.driver === e.name)
                              .forEach((l) => update("loads", l.id, { driver: v.name }));
                          }
                          setEditing("");
                        }}
                      />
                    </td>
                  </tr>
                ) : null}
                {openPay === e.id ? (
                  <tr className="border-b border-border">
                    <td colSpan={12} className="p-0">
                      <DriverPaySetup employee={e} />
                    </td>
                  </tr>
                ) : null}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
