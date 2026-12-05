import { queryOptions } from "@tanstack/react-query";

import { complianceFn, complianceSummaryFn } from "./compliance.functions";

export const complianceQuery = () => queryOptions({ queryKey: ["compliance"], queryFn: () => complianceFn(), staleTime: 30_000 });
export const complianceSummaryQuery = () =>
  queryOptions({ queryKey: ["compliance", "summary"], queryFn: () => complianceSummaryFn(), staleTime: 30_000 });
