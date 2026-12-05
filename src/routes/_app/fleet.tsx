import { createFileRoute, Link, Outlet, useMatch } from "@tanstack/react-router";
import { z } from "zod";

import { DriverLink, UnitLink } from "@/components/layout/DetailLink";
import { RecordsPage } from "@/features/fleet/components/RecordsPage";
import { recordsQuery } from "@/features/fleet/fleet.query";

export const Route = createFileRoute("/_app/fleet")({
  validateSearch: z.object({ tab: z.enum(["truck", "trailer"]).catch("truck") }),
  loaderDeps: ({ search }) => ({ tab: search.tab }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(recordsQuery(deps.tab)),
  component: Fleet,
});

function Fleet() {
  const { tab } = Route.useSearch();
  const { user } = Route.useRouteContext();
  const child = useMatch({ from: "/_app/fleet/$kind/$id", shouldThrow: false });
  if (child) return <Outlet />;
  const tabs = (
    <div className="mb-4 flex gap-1.5">
      {(["truck", "trailer"] as const).map((t) => (
        <Link
          key={t}
          to="/fleet"
          search={{ tab: t }}
          className={`rounded-[10px] px-4 py-2 text-[12px] ${tab === t ? "bg-secondary text-foreground" : "bg-card text-muted-foreground"}`}
        >
          {t === "truck" ? "Trucks" : "Trailers"}
        </Link>
      ))}
    </div>
  );
  return (
    <RecordsPage
      key={tab}
      entity={tab}
      role={user.role}
      tabs={tabs}
      detail={(id) => <UnitLink kind={tab} id={id} />}
    />
  );
}
