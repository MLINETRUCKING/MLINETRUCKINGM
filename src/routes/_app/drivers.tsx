import { createFileRoute } from "@tanstack/react-router";

import { Placeholder } from "@/components/layout/Placeholder";

export const Route = createFileRoute("/_app/drivers")({
  component: () => <Placeholder title="Drivers" phase={1} />,
});
