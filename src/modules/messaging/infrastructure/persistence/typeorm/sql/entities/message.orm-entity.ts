import { EntitySchema } from "typeorm";
import { MessageStatus } from "../../../../../domain/message-status";

export const MESSAGE_ENTITY_NAME = "MessageOrmEntity";

export interface MessageRow {
  messageId: string;
  tenantId: string;
  conversationId: string;
  to: string;
  text: string;
  status: MessageStatus;
  version: number;
  lastEventId: string | null;
  statusOccurredAt: Date | null;
  sentAt: Date | null;
  deliveredAt: Date | null;
  readAt: Date | null;
  failedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export function createMessageEntitySchema(
  dbType: "sqlite" | "postgres" | "mysql"
): EntitySchema<MessageRow> {
  const tsType = dbType === "postgres" ? "timestamptz" : "datetime";
  const tsPrecision = dbType === "mysql" ? 3 : undefined;

  return new EntitySchema<MessageRow>({
    name: MESSAGE_ENTITY_NAME,
    tableName: "messages",
    columns: {
      messageId: { name: "message_id", type: "varchar", length: 128, primary: true },
      tenantId: { name: "tenant_id", type: "varchar", length: 64, nullable: false },
      conversationId: { name: "conversation_id", type: "varchar", length: 128, nullable: false },
      to: { name: "recipient_to", type: "varchar", length: 32, nullable: false },
      text: { name: "text", type: "text", nullable: false },
      status: { name: "status", type: "varchar", length: 24, nullable: false },
      version: { name: "version", type: "integer", nullable: false, default: 1 },
      lastEventId: { name: "last_event_id", type: "varchar", length: 128, nullable: true },
      statusOccurredAt: {
        name: "status_occurred_at",
        type: tsType,
        precision: tsPrecision,
        nullable: true,
      },
      sentAt: { name: "sent_at", type: tsType, precision: tsPrecision, nullable: true },
      deliveredAt: { name: "delivered_at", type: tsType, precision: tsPrecision, nullable: true },
      readAt: { name: "read_at", type: tsType, precision: tsPrecision, nullable: true },
      failedAt: { name: "failed_at", type: tsType, precision: tsPrecision, nullable: true },
      createdAt: { name: "created_at", type: tsType, precision: tsPrecision, nullable: false },
      updatedAt: { name: "updated_at", type: tsType, precision: tsPrecision, nullable: false },
    },
    indices: [
      {
        name: "idx_messages_tenant_conv_created",
        columns: ["tenantId", "conversationId", "createdAt", "messageId"],
      },
      {
        name: "idx_messages_tenant_msg",
        columns: ["tenantId", "messageId"],
      },
    ],
  });
}
