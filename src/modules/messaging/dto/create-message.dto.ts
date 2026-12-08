import { z } from "zod";

export const createMessageSchema = z.object({
  tenantId: z
    .string({ required_error: "tenantId is required" })
    .trim()
    .min(1, "tenantId must not be empty")
    .max(64, "tenantId must not exceed 64 characters")
    .regex(/^[a-zA-Z0-9_-]+$/, "tenantId may only contain letters, digits, hyphens, and underscores"),
  conversationId: z
    .string({ required_error: "conversationId is required" })
    .trim()
    .min(1, "conversationId must not be empty")
    .max(128, "conversationId must not exceed 128 characters"),
  to: z
    .string({ required_error: "to is required" })
    .trim()
    .min(3, "to must be at least 3 characters")
    .max(32, "to must not exceed 32 characters")
    .regex(/^\+?[1-9]\d{6,14}$/, "to must be a valid phone number in E.164 format (e.g. +919876543210)"),
  text: z
    .string({ required_error: "text is required" })
    .trim()
    .min(1, "text must not be empty")
    .max(4096, "text must not exceed 4096 characters"),
});

export type CreateMessageDto = z.infer<typeof createMessageSchema>;
