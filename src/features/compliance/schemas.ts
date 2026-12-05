import { z } from "zod";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");

export const itemInput = z.object({
  id: z.string().uuid().optional(),
  subject: z.enum(["DRIVER", "TRUCK", "TRAILER", "COMPANY"]),
  subjectId: z.string().uuid().nullable().optional(),
  kind: z.string().min(1).max(40),
  dueDate: date,
  notes: z.string().max(2000).nullable().optional(),
});

export const idInput = z.object({ id: z.string().uuid() });

export const MAX_UPLOAD = 5 * 1024 * 1024;
