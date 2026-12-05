import { createFileRoute } from "@tanstack/react-router";

import { Placeholder } from "@/components/layout/Placeholder";

export const Route = createFileRoute("/_app/settlements")({
  component: () => <Placeholder title="Settlements" phase={4} />,
});
