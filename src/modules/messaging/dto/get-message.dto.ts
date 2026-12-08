import { z } from "zod";

export const getMessageParamsSchema = z.object({
  messageId: z
    .string()
    .trim()
    .min(1, "messageId must not be empty")
    .max(128, "messageId must not exceed 128 characters"),
});
