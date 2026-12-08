import { MessageStatus } from "../domain/message-status";
import { WebhookIngestOutcome } from "../dto/provider-webhook.dto";

export interface WebhookJobPayload {
  eventId: string;
  correlationId?: string;
}

export interface WebhookJobExecutionResult {
  outcome: Extract<WebhookIngestOutcome, "APPLIED" | "IGNORED_OUT_OF_ORDER" | "DEAD_LETTERED">;
  currentMessageStatus?: MessageStatus;
}

export interface DeadLetterEntry {
  eventId: string;
  attempts: number;
  errorMessage: string;
  failedAt: Date;
}

export interface WebhookQueuePort {
  /**
   * Enqueues a persisted webhook event for background processing with retry/backoff.
   */
  enqueue(job: WebhookJobPayload): void;

  /**
   * Enqueues a persisted webhook event and awaits worker execution (including retries).
   */
  enqueueAndWait(job: WebhookJobPayload): Promise<WebhookJobExecutionResult>;

  /**
   * Returns a snapshot of dead-lettered jobs for diagnostics/tests.
   */
  getDeadLetterQueue(): DeadLetterEntry[];

  /**
   * Gracefully waits for active jobs during server shutdown.
   */
  drain(): Promise<void>;
}
