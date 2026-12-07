import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { ArrowLeft, Printer } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { invoiceFn, issueInvoiceFn } from "@/features/billing/billing.functions";

const invoiceQuery = (loadId: string) => queryOptions({ queryKey: ["invoice", loadId], queryFn: () => invoiceFn({ data: { loadId } }) });

export const Route = createFileRoute("/_app/invoice/$loadId")({
  beforeLoad: ({ context }) => {
    if (context.user.role === "DRIVER") throw redirect({ to: "/" });
  },
  loader: ({ context, params }) => context.queryClient.ensureQueryData(invoiceQuery(params.loadId)),
  component: Invoice,
});

const usd = (s: string) => `$${Number(s).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Invoice() {
  const { loadId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const { data } = useSuspenseQuery(invoiceQuery(loadId));
  const { company: c, load: l, broker: b } = data;
  const office = user.role === "OWNER" || user.role === "OFFICE";
  const issue = useMutation({
    mutationFn: () => issueInvoiceFn({ data: { loadId } }),
    onSuccess: async (r) => {
      await qc.invalidateQueries({ queryKey: ["invoice", loadId] });
      await qc.invalidateQueries({ queryKey: ["records"] });
      toast.success(`Invoice ${r.number} created`);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not create the invoice"),
  });
  const ready = data.missing.length === 0;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-2">
        <Link to="/loads" search={{ tab: "load" }} className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Loads
        </Link>
        <div className="flex gap-2">
          {!l.invoiceNumber && office ? (
            <Button disabled={!ready || issue.isPending} onClick={() => issue.mutate()} className="rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/80">
              Create invoice
            </Button>
          ) : null}
          <Button variant="ghost" disabled={!l.invoiceNumber} onClick={() => window.print()} className="rounded-[10px] bg-card">
            <Printer className="size-4" /> Print / PDF
          </Button>
        </div>
      </div>
      {!ready ? (
        <p className="no-print mb-4 rounded-[12px] bg-destructive/10 px-4 py-3 text-[13px] text-destructive">
          Add the {data.missing.join(", ")} on the load before invoicing.
        </p>
      ) : !l.invoiceNumber ? (
        <p className="no-print mb-4 rounded-[12px] bg-secondary px-4 py-3 text-[13px] text-muted-foreground">
          Preview. “Create invoice” gives it the next number and marks the load invoiced.
        </p>
      ) : null}

      <div className="rounded-[16px] bg-card p-8 text-[13px] print:bg-white print:p-0">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <div className="text-[20px] font-medium">{c.name}</div>
            {c.address ? <div className="whitespace-pre-line text-muted-foreground">{c.address}</div> : null}
            <div className="text-muted-foreground">{[c.phone, c.email].filter(Boolean).join(" · ")}</div>
            <div className="text-muted-foreground">
              {[c.mc ? `MC ${c.mc}` : null, c.dot ? `USDOT ${c.dot}` : null, c.ein ? `EIN ${c.ein}` : null].filter(Boolean).join(" · ")}
            </div>
          </div>
          <div className="text-right">
            <div className="display text-[34px] leading-none">Invoice</div>
            <div className="mt-2 tabular-nums">{l.invoiceNumber ?? "Draft"}</div>
            <div className="text-muted-foreground">Date {l.invoicedOn ?? new Date().toISOString().slice(0, 10)}</div>
            {c.paymentTerms ? <div className="text-muted-foreground">Terms {c.paymentTerms}</div> : null}
          </div>
        </div>

        <div className="mt-8 grid gap-6 sm:grid-cols-2">
          <div>
            <div className="label mb-1">Bill to</div>
            {b ? (
              <>
                <div className="font-medium">{b.name}</div>
                {b.address ? <div className="whitespace-pre-line text-muted-foreground">{b.address}</div> : null}
                <div className="text-muted-foreground">{[b.mc ? `MC ${b.mc}` : null, b.email, b.phone].filter(Boolean).join(" · ")}</div>
              </>
            ) : (
              <div className="text-destructive">No broker on this load</div>
            )}
          </div>
          <div>
            <div className="label mb-1">Load</div>
            <div>
              Load # {l.loadNumber}
              {l.poNumber ? ` · PO ${l.poNumber}` : ""}
            </div>
            <div className="text-muted-foreground">
              Pickup: {l.pickup ?? "—"} {l.pickupDate ? `(${l.pickupDate})` : ""}
            </div>
            <div className="text-muted-foreground">
              Delivery: {l.delivery ?? "—"} {l.deliveryDate ? `(${l.deliveryDate})` : ""}
            </div>
            <div className="text-muted-foreground">
              {[l.miles ? `${l.miles} mi` : null, l.truck ? `Truck ${l.truck}` : null, l.driver].filter(Boolean).join(" · ")}
            </div>
          </div>
        </div>

        <table className="mt-8 w-full">
          <thead>
            <tr className="border-b border-border">
              <th className="py-2 text-left font-normal text-muted-foreground">Description</th>
              <th className="py-2 text-right font-normal text-muted-foreground">Amount</th>
            </tr>
          </thead>
          <tbody>
            {data.lines.map((x) => (
              <tr key={x.label} className="border-b border-border/60">
                <td className="py-2">{x.label}</td>
                <td className="py-2 text-right tabular-nums">{usd(x.amount)}</td>
              </tr>
            ))}
            <tr>
              <td className="pt-4 text-right font-medium">Total due</td>
              <td className="pt-4 text-right text-[18px] font-medium tabular-nums">{usd(data.total)}</td>
            </tr>
          </tbody>
        </table>
        {c.remitNotes ? (
          <div className="mt-8">
            <div className="label mb-1">Remit to</div>
            <div className="whitespace-pre-line text-muted-foreground">{c.remitNotes}</div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
