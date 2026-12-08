import { ClockPort } from "../../../shared/ports/clock.port";
import { LoggerPort } from "../../../shared/ports/logger.port";
import { MetricsPort } from "../../../shared/ports/metrics.port";
import { MessageStatus } from "../domain/message-status";
import { MessageNotFoundError } from "../domain/messaging.errors";
import { WebhookProcessingStatus } from "../domain/webhook-event.entity";
import { MessageRepositoryPort } from "../ports/message.repository.port";
import { UnitOfWorkPort } from "../ports/unit-of-work.port";
import { WebhookEventRepositoryPort } from "../ports/webhook-event.repository.port";
import { WebhookJobExecutionResult } from "../ports/webhook-queue.port";

export class ProcessWebhookEventUseCase {
  constructor(
    private readonly unitOfWork: UnitOfWorkPort,
    private readonly messageRepo: MessageRepositoryPort,
    private readonly webhookEventRepo: WebhookEventRepositoryPort,
    private readonly clock: ClockPort,
    private readonly logger: LoggerPort,
    private readonly metrics: MetricsPort
  ) {}

  async execute(eventId: string, attemptNumber: number): Promise<WebhookJobExecutionResult> {
    return this.unitOfWork.runInTransaction(async (tx) => {
      const event = await this.webhookEventRepo.findByEventId(eventId, tx);
      if (!event) {
        throw new Error(`Persisted webhook event '${eventId}' could not be found`);
      }

      if (
        event.processingStatus === WebhookProcessingStatus.APPLIED ||
        event.processingStatus === WebhookProcessingStatus.IGNORED_OUT_OF_ORDER
      ) {
        return {
          outcome: event.processingStatus,
        };
      }

      const message = await this.messageRepo.findById(event.messageId, tx);
      if (!message) {
        throw new MessageNotFoundError(event.messageId);
      }

      const expectedVersion = message.version;
      const previousStatus = message.status;
      const now = this.clock.now();

      const decision = message.applyWebhookStatus({
        eventId: event.eventId,
        status: event.targetStatus,
        occurredAt: event.occurredAt,
        now,
      });

      if (!decision.allowed) {
        event.markProcessed(WebhookProcessingStatus.IGNORED_OUT_OF_ORDER, attemptNumber, now);
        await this.webhookEventRepo.update(event, tx);

        this.metrics.increment("webhooksOutOfOrderIgnored");
        this.logger.warn("webhook_transition_ignored", {
          eventId: event.eventId,
          messageId: message.messageId,
          tenantId: message.tenantId,
          currentStatus: previousStatus,
          incomingStatus: event.targetStatus,
          reason: decision.reason,
        });

        return {
          outcome: "IGNORED_OUT_OF_ORDER",
          currentMessageStatus: previousStatus,
        };
      }

      const updatedMessage = await this.messageRepo.updateWithOptimisticLock(
        message,
        expectedVersion,
        tx
      );

      event.markProcessed(WebhookProcessingStatus.APPLIED, attemptNumber, now);
      await this.webhookEventRepo.update(event, tx);

      this.metrics.increment("webhooksApplied");
      this.logger.info("webhook_transition_applied", {
        eventId: event.eventId,
        messageId: updatedMessage.messageId,
        tenantId: updatedMessage.tenantId,
        fromStatus: previousStatus,
        toStatus: updatedMessage.status,
        version: updatedMessage.version,
      });

      return {
        outcome: "APPLIED",
        currentMessageStatus: updatedMessage.status,
      };
    });
  }

  async markDeadLettered(eventId: string, attempts: number, errorMessage: string): Promise<void> {
    const event = await this.webhookEventRepo.findByEventId(eventId);
    if (!event) {
      return;
    }

    event.markDeadLettered(attempts, errorMessage, this.clock.now());
    await this.webhookEventRepo.update(event);
    this.metrics.increment("webhooksDeadLettered");
    this.logger.error("webhook_dead_lettered", {
      eventId,
      messageId: event.messageId,
      attempts,
      errorMessage,
    });
  }
}

export type WebhookTargetStatusType = MessageStatus;
