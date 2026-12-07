import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";

import { RecordsPage } from "@/features/fleet/components/RecordsPage";
import { recordsQuery } from "@/features/fleet/fleet.query";

export const Route = createFileRoute("/_app/loads")({
  validateSearch: z.object({ tab: z.enum(["load", "broker"]).catch("load") }),
  loaderDeps: ({ search }) => ({ tab: search.tab }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(recordsQuery(deps.tab)),
  component: Loads,
});

function Loads() {
  const { tab } = Route.useSearch();
  const { user } = Route.useRouteContext();
  const tabs =
    user.role === "DRIVER" ? null : (
      <div className="mb-4 flex gap-1.5">
        {(["load", "broker"] as const).map((t) => (
          <Link
            key={t}
            to="/loads"
            search={{ tab: t }}
            className={`rounded-[10px] px-4 py-2 text-[12px] ${tab === t ? "bg-secondary text-foreground" : "bg-card text-muted-foreground"}`}
          >
            {t === "load" ? "Loads" : "Brokers"}
          </Link>
        ))}
      </div>
    );
  return <RecordsPage key={tab} entity={user.role === "DRIVER" ? "load" : tab} role={user.role} tabs={tabs} />;
}
