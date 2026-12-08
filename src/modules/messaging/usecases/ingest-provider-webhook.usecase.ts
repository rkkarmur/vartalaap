import { getCorrelationContext } from "../../../shared/domain/correlation";
import { ClockPort } from "../../../shared/ports/clock.port";
import { LoggerPort } from "../../../shared/ports/logger.port";
import { MetricsPort } from "../../../shared/ports/metrics.port";
import { MessageNotFoundError } from "../domain/messaging.errors";
import { WebhookEvent, WebhookProcessingStatus } from "../domain/webhook-event.entity";
import {
  ProviderWebhookDataDto,
  ProviderWebhookDto,
  providerWebhookSchema,
} from "../dto/provider-webhook.dto";
import { parseWithSchema } from "../dto/validation";
import { MessageRepositoryPort } from "../ports/message.repository.port";
import { WebhookEventRepositoryPort } from "../ports/webhook-event.repository.port";
import { WebhookQueuePort } from "../ports/webhook-queue.port";

export class IngestProviderWebhookUseCase {
  constructor(
    private readonly messageRepo: MessageRepositoryPort,
    private readonly webhookEventRepo: WebhookEventRepositoryPort,
    private readonly queue: WebhookQueuePort,
    private readonly clock: ClockPort,
    private readonly logger: LoggerPort,
    private readonly metrics: MetricsPort,
    private readonly processingMode: "inline" | "async"
  ) {}

  async execute(payload: unknown): Promise<{ httpStatus: number; data: ProviderWebhookDataDto }> {
    this.metrics.increment("webhooksReceived");

    let dto: ProviderWebhookDto;
    try {
      dto = parseWithSchema(providerWebhookSchema, payload, "Webhook payload");
    } catch (err) {
      this.metrics.increment("webhooksValidationFailed");
      throw err;
    }

    // Fast-path idempotency check before checking message existence or inserting
    const existing = await this.webhookEventRepo.findByEventId(dto.eventId);
    if (existing) {
      this.metrics.increment("webhooksDuplicateIgnored");
      this.logger.info("webhook_duplicate_ignored", {
        eventId: dto.eventId,
        messageId: dto.messageId,
        existingProcessingStatus: existing.processingStatus,
      });

      return {
        httpStatus: 200,
        data: {
          eventId: existing.eventId,
          messageId: existing.messageId,
          status: existing.targetStatus,
          duplicate: true,
          outcome: "DUPLICATE_IGNORED",
        },
      };
    }

    const message = await this.messageRepo.findById(dto.messageId);
    if (!message) {
      this.metrics.increment("webhooksUnknownMessage");
      this.logger.warn("webhook_unknown_message", {
        eventId: dto.eventId,
        messageId: dto.messageId,
        status: dto.status,
      });
      throw new MessageNotFoundError(dto.messageId);
    }

    // Persist the work item durably BEFORE acknowledging or dispatching
    const pendingEvent = WebhookEvent.createPending({
      eventId: dto.eventId,
      messageId: dto.messageId,
      targetStatus: dto.status,
      occurredAt: new Date(dto.occurredAt),
      now: this.clock.now(),
    });

    const inserted = await this.webhookEventRepo.insertIdempotently(pendingEvent);
    if (!inserted.created) {
      this.metrics.increment("webhooksDuplicateIgnored");
      this.logger.info("webhook_duplicate_race_ignored", {
        eventId: dto.eventId,
        messageId: dto.messageId,
      });

      return {
        httpStatus: 200,
        data: {
          eventId: inserted.event.eventId,
          messageId: inserted.event.messageId,
          status: inserted.event.targetStatus,
          duplicate: true,
          outcome: "DUPLICATE_IGNORED",
        },
      };
    }

    const correlationId = getCorrelationContext()?.correlationId;

    if (this.processingMode === "async") {
      this.queue.enqueue({ eventId: inserted.event.eventId, correlationId });
      return {
        httpStatus: 202,
        data: {
          eventId: inserted.event.eventId,
          messageId: inserted.event.messageId,
          status: inserted.event.targetStatus,
          duplicate: false,
          outcome: "QUEUED_FOR_PROCESSING",
        },
      };
    }

    const result = await this.queue.enqueueAndWait({
      eventId: inserted.event.eventId,
      correlationId,
    });

    return {
      httpStatus: result.outcome === WebhookProcessingStatus.DEAD_LETTERED ? 500 : 200,
      data: {
        eventId: inserted.event.eventId,
        messageId: inserted.event.messageId,
        status: inserted.event.targetStatus,
        duplicate: false,
        outcome: result.outcome,
        currentMessageStatus: result.currentMessageStatus,
      },
    };
  }
}
