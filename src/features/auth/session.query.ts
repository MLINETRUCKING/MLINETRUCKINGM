import { queryOptions } from "@tanstack/react-query";

import { getSessionFn } from "./session.functions";

export const sessionQuery = () =>
  queryOptions({ queryKey: ["session"], queryFn: () => getSessionFn(), staleTime: 60_000 });
