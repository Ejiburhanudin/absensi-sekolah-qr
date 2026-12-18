import { z } from "zod";

export const studentCorrectionHistoryQuerySchema = z.object({
  status: z
    .enum(["all", "pending", "approved", "rejected"])
    .optional()
    .default("all"),
  page: z.coerce.number().int().min(1).max(10000).optional().default(1),
});
