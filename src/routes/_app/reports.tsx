import { createFileRoute } from "@tanstack/react-router";

import { Placeholder } from "@/components/layout/Placeholder";

export const Route = createFileRoute("/_app/reports")({
  component: () => <Placeholder title="Reports" phase={6} />,
});
