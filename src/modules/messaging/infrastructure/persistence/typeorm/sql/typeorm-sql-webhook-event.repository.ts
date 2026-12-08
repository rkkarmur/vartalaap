import { DataSource, EntityManager, QueryFailedError, Repository } from "typeorm";
import { WebhookEvent } from "../../../../domain/webhook-event.entity";
import { TransactionContext } from "../../../../ports/message.repository.port";
import {
  InsertWebhookEventResult,
  WebhookEventRepositoryPort,
} from "../../../../ports/webhook-event.repository.port";
import { WEBHOOK_EVENT_ENTITY_NAME, WebhookEventRow } from "./entities/webhook-event.orm-entity";

function toDomain(row: WebhookEventRow): WebhookEvent {
  return WebhookEvent.rehydrate({
    eventId: row.eventId,
    messageId: row.messageId,
    targetStatus: row.targetStatus,
    occurredAt: new Date(row.occurredAt),
    processingStatus: row.processingStatus,
    attempts: row.attempts,
    lastError: row.lastError,
    receivedAt: new Date(row.receivedAt),
    processedAt: row.processedAt ? new Date(row.processedAt) : null,
  });
}

function toRow(event: WebhookEvent): WebhookEventRow {
  return event.toSnapshot();
}

function isUniqueConstraintError(err: unknown): boolean {
  if (!(err instanceof QueryFailedError)) return false;
  const driverErr = err.driverError as { code?: string; errno?: number } | undefined;
  return (
    driverErr?.code === "23505" || // PostgreSQL unique_violation
    driverErr?.code === "ER_DUP_ENTRY" || // MySQL duplicate entry
    driverErr?.errno === 1062 ||
    driverErr?.code === "SQLITE_CONSTRAINT" ||
    driverErr?.errno === 19
  );
}

export class TypeOrmSqlWebhookEventRepository implements WebhookEventRepositoryPort {
  constructor(private readonly dataSource: DataSource) {}

  private repo(tx?: TransactionContext): Repository<WebhookEventRow> {
    if (tx instanceof EntityManager) {
      return tx.getRepository<WebhookEventRow>(WEBHOOK_EVENT_ENTITY_NAME);
    }
    return this.dataSource.getRepository<WebhookEventRow>(WEBHOOK_EVENT_ENTITY_NAME);
  }

  async insertIdempotently(
    event: WebhookEvent,
    tx?: TransactionContext
  ): Promise<InsertWebhookEventResult> {
    const row = toRow(event);
    try {
      await this.repo(tx).insert(row);
      return { created: true, event };
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        const existing = await this.findByEventId(event.eventId, tx);
        if (existing) {
          return { created: false, event: existing };
        }
      }
      throw err;
    }
  }

  async findByEventId(eventId: string, tx?: TransactionContext): Promise<WebhookEvent | null> {
    const row = await this.repo(tx).findOne({ where: { eventId } });
    return row ? toDomain(row) : null;
  }

  async update(event: WebhookEvent, tx?: TransactionContext): Promise<WebhookEvent> {
    const saved = await this.repo(tx).save(toRow(event));
    return toDomain(saved);
  }
}
