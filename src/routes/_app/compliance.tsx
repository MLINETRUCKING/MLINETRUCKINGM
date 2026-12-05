import { createFileRoute } from "@tanstack/react-router";

import { CompliancePage } from "@/features/compliance/components/CompliancePage";
import { complianceQuery } from "@/features/compliance/compliance.query";

export const Route = createFileRoute("/_app/compliance")({
  loader: ({ context }) => context.queryClient.ensureQueryData(complianceQuery()),
  component: () => <CompliancePage role={Route.useRouteContext().user.role} />,
});
