import { createFileRoute } from "@tanstack/react-router";

import { Placeholder } from "@/components/layout/Placeholder";

export const Route = createFileRoute("/_app/settings")({
  component: () => <Placeholder title="Settings" phase={0} />,
});
