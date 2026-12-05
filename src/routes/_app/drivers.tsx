import { createFileRoute } from "@tanstack/react-router";

import { RecordsPage } from "@/features/fleet/components/RecordsPage";
import { recordsQuery } from "@/features/fleet/fleet.query";

export const Route = createFileRoute("/_app/drivers")({
  loader: ({ context }) => context.queryClient.ensureQueryData(recordsQuery("driver")),
  component: () => <RecordsPage entity="driver" role={Route.useRouteContext().user.role} />,
});
