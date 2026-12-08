import { EntitySchema } from "typeorm";
import { WebhookTargetStatus } from "../../../../../domain/message-status";
import { WebhookProcessingStatus } from "../../../../../domain/webhook-event.entity";

export const WEBHOOK_EVENT_ENTITY_NAME = "WebhookEventOrmEntity";

export interface WebhookEventRow {
  eventId: string;
  messageId: string;
  targetStatus: WebhookTargetStatus;
  occurredAt: Date;
  processingStatus: WebhookProcessingStatus;
  attempts: number;
  lastError: string | null;
  receivedAt: Date;
  processedAt: Date | null;
}

export function createWebhookEventEntitySchema(
  dbType: "sqlite" | "postgres" | "mysql"
): EntitySchema<WebhookEventRow> {
  const tsType = dbType === "postgres" ? "timestamptz" : "datetime";
  const tsPrecision = dbType === "mysql" ? 3 : undefined;

  return new EntitySchema<WebhookEventRow>({
    name: WEBHOOK_EVENT_ENTITY_NAME,
    tableName: "webhook_events",
    columns: {
      eventId: { name: "event_id", type: "varchar", length: 128, primary: true },
      messageId: { name: "message_id", type: "varchar", length: 128, nullable: false },
      targetStatus: { name: "target_status", type: "varchar", length: 24, nullable: false },
      occurredAt: { name: "occurred_at", type: tsType, precision: tsPrecision, nullable: false },
      processingStatus: { name: "processing_status", type: "varchar", length: 32, nullable: false },
      attempts: { name: "attempts", type: "integer", nullable: false, default: 0 },
      lastError: { name: "last_error", type: "text", nullable: true },
      receivedAt: { name: "received_at", type: tsType, precision: tsPrecision, nullable: false },
      processedAt: { name: "processed_at", type: tsType, precision: tsPrecision, nullable: true },
    },
    indices: [
      {
        name: "idx_webhook_events_message_id",
        columns: ["messageId"],
      },
    ],
  });
}
