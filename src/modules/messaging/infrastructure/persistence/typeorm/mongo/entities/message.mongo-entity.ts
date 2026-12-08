import { ObjectId } from "mongodb";
import { Column, Entity, ObjectIdColumn } from "typeorm";
import { MessageStatus } from "../../../../../domain/message-status";

@Entity({ name: "messages" })
export class MessageMongoEntity {
  @ObjectIdColumn()
  _id!: ObjectId;

  @Column({ type: "varchar" })
  messageId!: string;

  @Column({ type: "varchar" })
  tenantId!: string;

  @Column({ type: "varchar" })
  conversationId!: string;

  @Column({ type: "varchar" })
  to!: string;

  @Column({ type: "varchar" })
  text!: string;

  @Column({ type: "varchar" })
  status!: MessageStatus;

  @Column({ type: "integer" })
  version!: number;

  @Column({ type: "varchar", nullable: true })
  lastEventId!: string | null;

  @Column({ type: "timestamp", nullable: true })
  statusOccurredAt!: Date | null;

  @Column({ type: "timestamp", nullable: true })
  sentAt!: Date | null;

  @Column({ type: "timestamp", nullable: true })
  deliveredAt!: Date | null;

  @Column({ type: "timestamp", nullable: true })
  readAt!: Date | null;

  @Column({ type: "timestamp", nullable: true })
  failedAt!: Date | null;

  @Column({ type: "timestamp" })
  createdAt!: Date;

  @Column({ type: "timestamp" })
  updatedAt!: Date;
}
