import { createFileRoute } from "@tanstack/react-router";

import { Placeholder } from "@/components/layout/Placeholder";

export const Route = createFileRoute("/_app/compliance")({
  component: () => <Placeholder title="Compliance" phase={2} />,
});
