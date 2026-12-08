import { z } from "zod";
import { MessageStatus, WEBHOOK_TARGET_STATUSES } from "../domain/message-status";

export const providerWebhookSchema = z.object({
  eventId: z
    .string({ required_error: "eventId is required" })
    .trim()
    .min(1, "eventId must not be empty")
    .max(128, "eventId must not exceed 128 characters"),
  messageId: z
    .string({ required_error: "messageId is required" })
    .trim()
    .min(1, "messageId must not be empty")
    .max(128, "messageId must not exceed 128 characters"),
  status: z.enum(WEBHOOK_TARGET_STATUSES, {
    errorMap: () => ({
      message: `status must be one of: ${WEBHOOK_TARGET_STATUSES.join(", ")}`,
    }),
  }),
  occurredAt: z
    .string({ required_error: "occurredAt is required" })
    .datetime({ offset: true, message: "occurredAt must be a valid ISO-8601 UTC/offset datetime" }),
});

export type ProviderWebhookDto = z.infer<typeof providerWebhookSchema>;

export type WebhookIngestOutcome =
  | "QUEUED_FOR_PROCESSING"
  | "APPLIED"
  | "IGNORED_OUT_OF_ORDER"
  | "DUPLICATE_IGNORED"
  | "DEAD_LETTERED";

export interface ProviderWebhookDataDto {
  eventId: string;
  messageId: string;
  status: MessageStatus;
  duplicate: boolean;
  outcome: WebhookIngestOutcome;
  currentMessageStatus?: MessageStatus;
}
