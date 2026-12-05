import { createFileRoute } from "@tanstack/react-router";

import { Placeholder } from "@/components/layout/Placeholder";

export const Route = createFileRoute("/_app/money")({
  component: () => <Placeholder title="Money" phase={5} />,
});
