import { Brackets, DataSource, EntityManager, Repository } from "typeorm";
import { OptimisticLockError } from "../../../../../../shared/domain/app-error";
import { Message } from "../../../../domain/message.entity";
import { encodeMessageCursor } from "../../../../dto/list-messages.dto";
import {
  ListConversationMessagesParams,
  MessageRepositoryPort,
  PaginatedMessagesResult,
  TransactionContext,
} from "../../../../ports/message.repository.port";
import { MESSAGE_ENTITY_NAME, MessageRow } from "./entities/message.orm-entity";

function toDomain(row: MessageRow): Message {
  return Message.rehydrate({
    messageId: row.messageId,
    tenantId: row.tenantId,
    conversationId: row.conversationId,
    to: row.to,
    text: row.text,
    status: row.status,
    version: row.version,
    lastEventId: row.lastEventId,
    statusOccurredAt: row.statusOccurredAt ? new Date(row.statusOccurredAt) : null,
    sentAt: row.sentAt ? new Date(row.sentAt) : null,
    deliveredAt: row.deliveredAt ? new Date(row.deliveredAt) : null,
    readAt: row.readAt ? new Date(row.readAt) : null,
    failedAt: row.failedAt ? new Date(row.failedAt) : null,
    createdAt: new Date(row.createdAt),
    updatedAt: new Date(row.updatedAt),
  });
}

function toRow(entity: Message): MessageRow {
  return entity.toSnapshot();
}

export class TypeOrmSqlMessageRepository implements MessageRepositoryPort {
  constructor(private readonly dataSource: DataSource) {}

  private repo(tx?: TransactionContext): Repository<MessageRow> {
    if (tx instanceof EntityManager) {
      return tx.getRepository<MessageRow>(MESSAGE_ENTITY_NAME);
    }
    return this.dataSource.getRepository<MessageRow>(MESSAGE_ENTITY_NAME);
  }

  async create(message: Message, tx?: TransactionContext): Promise<Message> {
    const saved = await this.repo(tx).save(toRow(message));
    return toDomain(saved);
  }

  async findById(messageId: string, tx?: TransactionContext): Promise<Message | null> {
    const row = await this.repo(tx).findOne({ where: { messageId } });
    return row ? toDomain(row) : null;
  }

  async findByIdForTenant(
    messageId: string,
    tenantId: string,
    tx?: TransactionContext
  ): Promise<Message | null> {
    const row = await this.repo(tx).findOne({ where: { messageId, tenantId } });
    return row ? toDomain(row) : null;
  }

  async listByConversation(
    params: ListConversationMessagesParams
  ): Promise<PaginatedMessagesResult> {
    const qb = this.repo()
      .createQueryBuilder("m")
      .where("m.tenantId = :tenantId", { tenantId: params.tenantId })
      .andWhere("m.conversationId = :conversationId", { conversationId: params.conversationId });

    if (params.cursor) {
      const cursorDate = new Date(params.cursor.createdAt);
      const cursorId = params.cursor.messageId;
      qb.andWhere(
        new Brackets((sub) => {
          sub.where("m.createdAt > :cursorDate", { cursorDate }).orWhere(
            new Brackets((tie) => {
              tie
                .where("m.createdAt = :cursorDate", { cursorDate })
                .andWhere("m.messageId > :cursorId", { cursorId });
            })
          );
        })
      );
    }

    const rows = await qb
      .orderBy("m.createdAt", "ASC")
      .addOrderBy("m.messageId", "ASC")
      .take(params.limit + 1)
      .getMany();

    const hasMore = rows.length > params.limit;
    const sliced = hasMore ? rows.slice(0, params.limit) : rows;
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
    tx?: TransactionContext
  ): Promise<Message> {
    const snap = message.toSnapshot();
    const nextVersion = expectedVersion + 1;

    const result = await this.repo(tx)
      .createQueryBuilder()
      .update(MESSAGE_ENTITY_NAME)
      .set({
        status: snap.status,
        version: nextVersion,
        lastEventId: snap.lastEventId,
        statusOccurredAt: snap.statusOccurredAt,
        sentAt: snap.sentAt,
        deliveredAt: snap.deliveredAt,
        readAt: snap.readAt,
        failedAt: snap.failedAt,
        updatedAt: snap.updatedAt,
      })
      .where("messageId = :messageId", { messageId: snap.messageId })
      .andWhere("version = :expectedVersion", { expectedVersion })
      .execute();

    if (!result.affected || result.affected === 0) {
      throw new OptimisticLockError();
    }

    return Message.rehydrate({
      ...snap,
      version: nextVersion,
    });
  }
}
