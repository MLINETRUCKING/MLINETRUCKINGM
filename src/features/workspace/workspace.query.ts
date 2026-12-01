import { queryOptions } from "@tanstack/react-query";

import { getWorkspace } from "./workspace.functions";

/** The signed-in user's business data. Shared by the route loader (SSR) and the store. */
export const workspaceQuery = (userId: string | null) =>
  queryOptions({
    queryKey: ["workspace", userId] as const,
    queryFn: () => getWorkspace(),
    staleTime: 10_000,
  });
