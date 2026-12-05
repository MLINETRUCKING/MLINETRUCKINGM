import { createFileRoute, Outlet, useMatch } from "@tanstack/react-router";

import { DriverLink, UnitLink } from "@/components/layout/DetailLink";
import { RecordsPage } from "@/features/fleet/components/RecordsPage";
import { recordsQuery } from "@/features/fleet/fleet.query";

export const Route = createFileRoute("/_app/drivers")({
  loader: ({ context }) => context.queryClient.ensureQueryData(recordsQuery("driver")),
  component: Drivers,
});

function Drivers() {
  const child = useMatch({ from: "/_app/drivers/$id", shouldThrow: false });
  const { user } = Route.useRouteContext();
  if (child) return <Outlet />;
  return <RecordsPage entity="driver" role={user.role} detail={(id) => <DriverLink id={id} />} />;
}
