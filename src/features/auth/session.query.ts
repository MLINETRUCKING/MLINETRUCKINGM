import { queryOptions } from "@tanstack/react-query";

import { getSessionFn } from "./session.functions";

/** Cached for a minute; sign-in / sign-out clear it explicitly. */
export const sessionQuery = () =>
  queryOptions({ queryKey: ["session"], queryFn: () => getSessionFn(), staleTime: 60_000 });
