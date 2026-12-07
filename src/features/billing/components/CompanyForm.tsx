import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

import { companyFn, saveCompanyFn } from "../billing.functions";

const inputCls = "w-full rounded-[10px] border-0 bg-secondary px-3 py-2 text-[14px] outline-none focus:ring-2 focus:ring-ring";

const FIELDS: { name: string; label: string; area?: boolean; type?: string }[] = [
  { name: "name", label: "Company legal name" },
  { name: "phone", label: "Phone" },
  { name: "email", label: "Billing email" },
  { name: "mc", label: "MC #" },
  { name: "dot", label: "USDOT #" },
  { name: "ein", label: "EIN" },
  { name: "paymentTerms", label: "Payment terms (e.g. Net 30)" },
  { name: "invoicePrefix", label: "Invoice number prefix" },
  { name: "nextInvoice", label: "Next invoice number", type: "number" },
  { name: "address", label: "Address", area: true },
  { name: "remitNotes", label: "Remit to / payment instructions (factoring company, bank, Zelle…)", area: true },
];

/** Company details printed on invoices (owner only). */
export function CompanyForm() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["company"], queryFn: () => companyFn() });
  const save = useMutation({
    mutationFn: (fd: FormData) => saveCompanyFn({ data: Object.fromEntries(fd.entries()) }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["company"] });
      toast.success("Company details saved");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
  });
  if (!data) return null;
  const values = data as Record<string, string | number | null>;
  return (
    <section className="mt-10">
      <h2 className="display mb-1 text-[28px]">Company</h2>
      <p className="mb-4 text-[13px] text-muted-foreground">Printed on every invoice.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate(new FormData(e.currentTarget));
        }}
        className="grid gap-3 rounded-[16px] bg-card p-5 sm:grid-cols-2 lg:grid-cols-3"
      >
        {FIELDS.map((f) => (
          <label key={f.name} className={`block space-y-1 ${f.area ? "sm:col-span-2 lg:col-span-3" : ""}`}>
            <span className="text-[12px] text-muted-foreground">{f.label}</span>
            {f.area ? (
              <textarea name={f.name} rows={3} defaultValue={String(values[f.name] ?? "")} className={inputCls} />
            ) : (
              <input name={f.name} type={f.type ?? "text"} required={f.name === "name" || f.name === "nextInvoice"} defaultValue={String(values[f.name] ?? "")} className={inputCls} />
            )}
          </label>
        ))}
        <div className="flex justify-end sm:col-span-2 lg:col-span-3">
          <Button type="submit" disabled={save.isPending} className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
            {save.isPending ? "Saving…" : "Save company details"}
          </Button>
        </div>
      </form>
    </section>
  );
}
