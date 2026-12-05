import { createFileRoute } from "@tanstack/react-router";

import { Placeholder } from "@/components/layout/Placeholder";

export const Route = createFileRoute("/_app/fleet")({
  component: () => <Placeholder title="Fleet" phase={1} />,
});
