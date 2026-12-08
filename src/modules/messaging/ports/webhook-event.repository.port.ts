import { WebhookEvent } from "../domain/webhook-event.entity";
import { TransactionContext } from "./message.repository.port";

export interface InsertWebhookEventResult {
  created: boolean;
  event: WebhookEvent;
}

export interface WebhookEventRepositoryPort {
  /**
   * Atomically inserts a new webhook event or returns the existing record if `eventId` already exists.
   * Relies on a database-level unique index on `eventId`.
   */
  insertIdempotently(
    event: WebhookEvent,
    tx?: TransactionContext
  ): Promise<InsertWebhookEventResult>;

  findByEventId(eventId: string, tx?: TransactionContext): Promise<WebhookEvent | null>;

  update(event: WebhookEvent, tx?: TransactionContext): Promise<WebhookEvent>;
}
