import { Message } from "../domain/message.entity";
import { MessageCursor } from "../dto/list-messages.dto";

export type TransactionContext = unknown;

export interface ListConversationMessagesParams {
  tenantId: string;
  conversationId: string;
  limit: number;
  cursor?: MessageCursor;
}

export interface PaginatedMessagesResult {
  items: Message[];
  hasMore: boolean;
  nextCursor: string | null;
}

export interface MessageRepositoryPort {
  create(message: Message, tx?: TransactionContext): Promise<Message>;

  findById(messageId: string, tx?: TransactionContext): Promise<Message | null>;

  findByIdForTenant(
    messageId: string,
    tenantId: string,
    tx?: TransactionContext
  ): Promise<Message | null>;

  listByConversation(
    params: ListConversationMessagesParams
  ): Promise<PaginatedMessagesResult>;

  /**
   * Updates message status/timestamps using optimistic concurrency (`expectedVersion`).
   * Throws OptimisticLockError when the stored version no longer matches `expectedVersion`.
   */
  updateWithOptimisticLock(
    message: Message,
    expectedVersion: number,
    tx?: TransactionContext
  ): Promise<Message>;
}
