import { DataSource, MongoRepository } from "typeorm";
import { WebhookEvent } from "../../../../domain/webhook-event.entity";
import { TransactionContext } from "../../../../ports/message.repository.port";
import {
  InsertWebhookEventResult,
  WebhookEventRepositoryPort,
} from "../../../../ports/webhook-event.repository.port";
import { WebhookEventMongoEntity } from "./entities/webhook-event.mongo-entity";

function toDomain(doc: WebhookEventMongoEntity): WebhookEvent {
  return WebhookEvent.rehydrate({
    eventId: doc.eventId,
    messageId: doc.messageId,
    targetStatus: doc.targetStatus,
    occurredAt: new Date(doc.occurredAt),
    processingStatus: doc.processingStatus,
    attempts: doc.attempts,
    lastError: doc.lastError ?? null,
    receivedAt: new Date(doc.receivedAt),
    processedAt: doc.processedAt ? new Date(doc.processedAt) : null,
  });
}

function toDoc(event: WebhookEvent): WebhookEventMongoEntity {
  const s = event.toSnapshot();
  const doc = new WebhookEventMongoEntity();
  doc.eventId = s.eventId;
  doc.messageId = s.messageId;
  doc.targetStatus = s.targetStatus;
  doc.occurredAt = s.occurredAt;
  doc.processingStatus = s.processingStatus;
  doc.attempts = s.attempts;
  doc.lastError = s.lastError;
  doc.receivedAt = s.receivedAt;
  doc.processedAt = s.processedAt;
  return doc;
}

export class TypeOrmMongoWebhookEventRepository implements WebhookEventRepositoryPort {
  constructor(private readonly dataSource: DataSource) {}

  private get repo(): MongoRepository<WebhookEventMongoEntity> {
    return this.dataSource.getMongoRepository(WebhookEventMongoEntity);
  }

  async insertIdempotently(
    event: WebhookEvent,
    _tx?: TransactionContext
  ): Promise<InsertWebhookEventResult> {
    try {
      await this.repo.insertOne(toDoc(event));
      return { created: true, event };
    } catch (err) {
      const code = (err as { code?: number })?.code;
      if (code === 11000) {
        const existing = await this.findByEventId(event.eventId);
        if (existing) {
          return { created: false, event: existing };
        }
      }
      throw err;
    }
  }

  async findByEventId(eventId: string, _tx?: TransactionContext): Promise<WebhookEvent | null> {
    const doc = await this.repo.findOneBy({ eventId });
    return doc ? toDomain(doc) : null;
  }

  async update(event: WebhookEvent, _tx?: TransactionContext): Promise<WebhookEvent> {
    const s = event.toSnapshot();
    await this.repo.updateOne(
      { eventId: s.eventId },
      {
        $set: {
          processingStatus: s.processingStatus,
          attempts: s.attempts,
          lastError: s.lastError,
          processedAt: s.processedAt,
        },
      }
    );
    return event;
  }
}
