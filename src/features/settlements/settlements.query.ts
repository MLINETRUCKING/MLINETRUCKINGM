import { queryOptions } from "@tanstack/react-query";

import { listSettlementsFn, settlementFn } from "./settlements.functions";

export const settlementsQuery = () => queryOptions({ queryKey: ["settlements"], queryFn: () => listSettlementsFn(), staleTime: 30_000 });
export const settlementQuery = (id: string) =>
  queryOptions({ queryKey: ["settlements", id], queryFn: () => settlementFn({ data: { id } }), staleTime: 10_000 });
