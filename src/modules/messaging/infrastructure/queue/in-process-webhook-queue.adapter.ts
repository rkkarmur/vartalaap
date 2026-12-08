import { runWithCorrelation } from "../../../../shared/domain/correlation";
import { LoggerPort } from "../../../../shared/ports/logger.port";
import { MetricsPort } from "../../../../shared/ports/metrics.port";
import {
  DeadLetterEntry,
  WebhookJobExecutionResult,
  WebhookJobPayload,
  WebhookQueuePort,
} from "../../ports/webhook-queue.port";
import { ProcessWebhookEventUseCase } from "../../usecases/process-webhook-event.usecase";

export interface InProcessWebhookQueueOptions {
  maxRetries: number;
  baseDelayMs: number;
}

/**
 * In-process async work queue with exponential backoff retries and Dead-Letter Queue (DLQ).
 *
 * Trade-off: Because queue state lives in Node.js memory, jobs currently mid-retry are lost on
 * hard process crashes; however, because webhook_events are persisted in the database as PENDING
 * before queueing, a recovery sweeper or external broker (SQS/Kafka/BullMQ) can replay them.
 */
export class InProcessWebhookQueueAdapter implements WebhookQueuePort {
  private readonly activeTasks = new Set<Promise<void>>();
  private readonly dlq: DeadLetterEntry[] = [];

  constructor(
    private readonly processUseCase: ProcessWebhookEventUseCase,
    private readonly logger: LoggerPort,
    private readonly metrics: MetricsPort,
    private readonly options: InProcessWebhookQueueOptions
  ) {}

  enqueue(job: WebhookJobPayload): void {
    const task = this.runWithRetries(job)
      .then(() => undefined)
      .catch((err) => {
        this.logger.error("webhook_background_task_unhandled", {
          eventId: job.eventId,
          error: err instanceof Error ? err.message : String(err),
        });
      })
      .finally(() => {
        this.activeTasks.delete(task);
      });

    this.activeTasks.add(task);
  }

  async enqueueAndWait(job: WebhookJobPayload): Promise<WebhookJobExecutionResult> {
    return this.runWithRetries(job);
  }

  getDeadLetterQueue(): DeadLetterEntry[] {
    return [...this.dlq];
  }

  async drain(): Promise<void> {
    if (this.activeTasks.size === 0) return;
    await Promise.allSettled([...this.activeTasks]);
  }

  private async runWithRetries(job: WebhookJobPayload): Promise<WebhookJobExecutionResult> {
    const totalAllowedAttempts = this.options.maxRetries + 1;
    let lastError: unknown;

    for (let attempt = 1; attempt <= totalAllowedAttempts; attempt++) {
      try {
        return await runWithCorrelation(
          { correlationId: job.correlationId ?? `worker-${job.eventId}` },
          () => this.processUseCase.execute(job.eventId, attempt)
        );
      } catch (err) {
        lastError = err;
        const message = err instanceof Error ? err.message : String(err);

        if (attempt < totalAllowedAttempts) {
          this.metrics.increment("webhooksRetries");
          const backoffMs = this.options.baseDelayMs * Math.pow(2, attempt - 1);
          this.logger.warn("webhook_processing_retry_scheduled", {
            eventId: job.eventId,
            attempt,
            maxAttempts: totalAllowedAttempts,
            backoffMs,
            error: message,
          });
          await new Promise((resolve) => setTimeout(resolve, backoffMs));
        }
      }
    }

    const finalMessage = lastError instanceof Error ? lastError.message : String(lastError);
    await this.processUseCase.markDeadLettered(job.eventId, totalAllowedAttempts, finalMessage);
    this.dlq.push({
      eventId: job.eventId,
      attempts: totalAllowedAttempts,
      errorMessage: finalMessage,
      failedAt: new Date(),
    });

    return {
      outcome: "DEAD_LETTERED",
    };
  }
}
