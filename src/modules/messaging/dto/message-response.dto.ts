import { Message } from "../domain/message.entity";
import { MessageStatus } from "../domain/message-status";

export interface MessageResponseDto {
  messageId: string;
  tenantId: string;
  conversationId: string;
  to: string;
  text: string;
  status: MessageStatus;
  version: number;
  lastEventId: string | null;
  statusOccurredAt: string | null;
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
  failedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export function toMessageResponseDto(message: Message): MessageResponseDto {
  return {
    messageId: message.messageId,
    tenantId: message.tenantId,
    conversationId: message.conversationId,
    to: message.to,
    text: message.text,
    status: message.status,
    version: message.version,
    lastEventId: message.lastEventId,
    statusOccurredAt: message.statusOccurredAt?.toISOString() ?? null,
    sentAt: message.sentAt?.toISOString() ?? null,
    deliveredAt: message.deliveredAt?.toISOString() ?? null,
    readAt: message.readAt?.toISOString() ?? null,
    failedAt: message.failedAt?.toISOString() ?? null,
    createdAt: message.createdAt.toISOString(),
    updatedAt: message.updatedAt.toISOString(),
  };
}
