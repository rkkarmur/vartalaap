import { z } from "zod";
import { ValidationError } from "../../../shared/domain/app-error";

export const listMessagesParamsSchema = z.object({
  conversationId: z
    .string()
    .trim()
    .min(1, "conversationId must not be empty")
    .max(128, "conversationId must not exceed 128 characters"),
});

export const listMessagesQuerySchema = z.object({
  limit: z.coerce
    .number({ invalid_type_error: "limit must be an integer" })
    .int("limit must be an integer")
    .min(1, "limit must be at least 1")
    .max(100, "limit must not exceed 100")
    .default(20),
  cursor: z.string().trim().min(1).max(512).optional(),
});

export interface MessageCursor {
  createdAt: string;
  messageId: string;
}

export function encodeMessageCursor(cursor: MessageCursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

export function decodeMessageCursor(rawCursor: string): MessageCursor {
  try {
    const decoded = Buffer.from(rawCursor, "base64url").toString("utf8");
    const parsed = JSON.parse(decoded) as unknown;
    const schema = z.object({
      createdAt: z.string().datetime({ offset: true }),
      messageId: z.string().min(1).max(128),
    });
    const validated = schema.safeParse(parsed);
    if (!validated.success) {
      throw new Error("Invalid cursor shape");
    }
    return validated.data;
  } catch {
    throw new ValidationError("Invalid pagination cursor", [
      { field: "cursor", message: "Cursor is malformed or expired" },
    ]);
  }
}
