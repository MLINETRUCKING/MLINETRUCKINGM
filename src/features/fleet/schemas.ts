import { z } from "zod";

import { ENTITIES, FIELDS, type Entity, type Field } from "./fields";

const blank = (v: unknown) => (v === "" || v === undefined ? null : v);

function fieldSchema(f: Field, isNew: boolean): z.ZodTypeAny {
  let s: z.ZodTypeAny;
  switch (f.kind) {
    case "date":
      s = z.preprocess(blank, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable());
      break;
    case "number":
      s = z.preprocess((v) => (blank(v) === null ? null : Number(v)), z.number().finite().nonnegative().nullable());
      break;
    case "select":
      s = z.preprocess(blank, z.enum(f.options!.map((o) => o[0]) as [string, ...string[]]).nullable());
      break;
    case "rel":
      s = z.preprocess(blank, z.string().uuid().nullable());
      break;
    default:
      s = z.preprocess(blank, z.string().trim().max(f.kind === "textarea" ? 4000 : 200).nullable());
  }
  return f.required || (isNew && f.requiredNew) ? s.refine((v) => v !== null, `${f.label} is required`) : s;
}

export const recordInput = (entity: Entity, isNew: boolean) =>
  z.object({
    id: z.string().uuid().optional(),
    data: z.object(Object.fromEntries(FIELDS[entity].filter((f) => !f.hidden).map((f) => [f.name, fieldSchema(f, isNew)]))),
  });

export const saveInput = z.object({ entity: z.enum(ENTITIES), id: z.string().uuid().optional(), data: z.record(z.string(), z.unknown()) });
export const listInput = z.object({ entity: z.enum(ENTITIES) });
