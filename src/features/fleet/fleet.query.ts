import { queryOptions } from "@tanstack/react-query";

import type { Entity } from "./fields";
import { listRecordsFn } from "./fleet.functions";

export const recordsQuery = (entity: Entity) =>
  queryOptions({ queryKey: ["records", entity], queryFn: () => listRecordsFn({ data: { entity } }), staleTime: 30_000 });
