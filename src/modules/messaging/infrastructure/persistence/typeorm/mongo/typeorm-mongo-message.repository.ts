import { DataSource, MongoRepository } from "typeorm";
import { OptimisticLockError } from "../../../../../../shared/domain/app-error";
import { Message } from "../../../../domain/message.entity";
import { encodeMessageCursor } from "../../../../dto/list-messages.dto";
import {
  ListConversationMessagesParams,
  MessageRepositoryPort,
  PaginatedMessagesResult,
  TransactionContext,
} from "../../../../ports/message.repository.port";
import { MessageMongoEntity } from "./entities/message.mongo-entity";

function toDomain(doc: MessageMongoEntity): Message {
  return Message.rehydrate({
    messageId: doc.messageId,
    tenantId: doc.tenantId,
    conversationId: doc.conversationId,
    to: doc.to,
    text: doc.text,
    status: doc.status,
    version: doc.version,
    lastEventId: doc.lastEventId ?? null,
    statusOccurredAt: doc.statusOccurredAt ? new Date(doc.statusOccurredAt) : null,
    sentAt: doc.sentAt ? new Date(doc.sentAt) : null,
    deliveredAt: doc.deliveredAt ? new Date(doc.deliveredAt) : null,
    readAt: doc.readAt ? new Date(doc.readAt) : null,
    failedAt: doc.failedAt ? new Date(doc.failedAt) : null,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
  });
}

function toDoc(entity: Message): MessageMongoEntity {
  const s = entity.toSnapshot();
  const doc = new MessageMongoEntity();
  doc.messageId = s.messageId;
  doc.tenantId = s.tenantId;
  doc.conversationId = s.conversationId;
  doc.to = s.to;
  doc.text = s.text;
  doc.status = s.status;
  doc.version = s.version;
  doc.lastEventId = s.lastEventId;
  doc.statusOccurredAt = s.statusOccurredAt;
  doc.sentAt = s.sentAt;
  doc.deliveredAt = s.deliveredAt;
  doc.readAt = s.readAt;
  doc.failedAt = s.failedAt;
  doc.createdAt = s.createdAt;
  doc.updatedAt = s.updatedAt;
  return doc;
}

export class TypeOrmMongoMessageRepository implements MessageRepositoryPort {
  constructor(private readonly dataSource: DataSource) {}

  private get repo(): MongoRepository<MessageMongoEntity> {
    return this.dataSource.getMongoRepository(MessageMongoEntity);
  }

  async create(message: Message, _tx?: TransactionContext): Promise<Message> {
    const saved = await this.repo.save(toDoc(message));
    return toDomain(saved);
  }

  async findById(messageId: string, _tx?: TransactionContext): Promise<Message | null> {
    const doc = await this.repo.findOneBy({ messageId });
    return doc ? toDomain(doc) : null;
  }

  async findByIdForTenant(
    messageId: string,
    tenantId: string,
    _tx?: TransactionContext
  ): Promise<Message | null> {
    const doc = await this.repo.findOneBy({ messageId, tenantId });
    return doc ? toDomain(doc) : null;
  }

  async listByConversation(
    params: ListConversationMessagesParams
  ): Promise<PaginatedMessagesResult> {
    const filter: Record<string, unknown> = {
      tenantId: params.tenantId,
      conversationId: params.conversationId,
    };

    if (params.cursor) {
      const cursorDate = new Date(params.cursor.createdAt);
      const cursorId = params.cursor.messageId;
      filter.$or = [
        { createdAt: { $gt: cursorDate } },
        { createdAt: cursorDate, messageId: { $gt: cursorId } },
      ];
    }

    const docs = await this.repo
      .createCursor(filter)
      .sort({ createdAt: 1, messageId: 1 })
      .limit(params.limit + 1)
      .toArray();

    const hasMore = docs.length > params.limit;
    const sliced = hasMore ? docs.slice(0, params.limit) : docs;
    const items = sliced.map(toDomain);
    const last = items.length > 0 ? items[items.length - 1] : null;

    return {
      items,
      hasMore,
      nextCursor:
        hasMore && last
          ? encodeMessageCursor({
              createdAt: last.createdAt.toISOString(),
              messageId: last.messageId,
            })
          : null,
    };
  }

  async updateWithOptimisticLock(
    message: Message,
    expectedVersion: number,
    _tx?: TransactionContext
  ): Promise<Message> {
    const snap = message.toSnapshot();
    const nextVersion = expectedVersion + 1;

    const result = await this.repo.findOneAndUpdate(
      { messageId: snap.messageId, version: expectedVersion },
      {
        $set: {
          status: snap.status,
          version: nextVersion,
          lastEventId: snap.lastEventId,
          statusOccurredAt: snap.statusOccurredAt,
          sentAt: snap.sentAt,
          deliveredAt: snap.deliveredAt,
          readAt: snap.readAt,
          failedAt: snap.failedAt,
          updatedAt: snap.updatedAt,
        },
      },
      { returnDocument: "after" }
    );

    if (!result) {
      throw new OptimisticLockError();
    }

    return Message.rehydrate({
      ...snap,
      version: nextVersion,
    });
  }
}
