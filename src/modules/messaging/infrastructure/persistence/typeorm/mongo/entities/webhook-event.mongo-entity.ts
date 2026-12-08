import { ObjectId } from "mongodb";
import { Column, Entity, ObjectIdColumn } from "typeorm";
import { WebhookTargetStatus } from "../../../../../domain/message-status";
import { WebhookProcessingStatus } from "../../../../../domain/webhook-event.entity";

@Entity({ name: "webhook_events" })
export class WebhookEventMongoEntity {
  @ObjectIdColumn()
  _id!: ObjectId;

  @Column({ type: "varchar" })
  eventId!: string;

  @Column({ type: "varchar" })
  messageId!: string;

  @Column({ type: "varchar" })
  targetStatus!: WebhookTargetStatus;

  @Column({ type: "timestamp" })
  occurredAt!: Date;

  @Column({ type: "varchar" })
  processingStatus!: WebhookProcessingStatus;

  @Column({ type: "integer" })
  attempts!: number;

  @Column({ type: "varchar", nullable: true })
  lastError!: string | null;

  @Column({ type: "timestamp" })
  receivedAt!: Date;

  @Column({ type: "timestamp", nullable: true })
  processedAt!: Date | null;
}
