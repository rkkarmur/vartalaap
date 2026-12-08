import { WebhookTargetStatus } from "./message-status";

export enum WebhookProcessingStatus {
  PENDING = "PENDING",
  APPLIED = "APPLIED",
  IGNORED_OUT_OF_ORDER = "IGNORED_OUT_OF_ORDER",
  DEAD_LETTERED = "DEAD_LETTERED",
}

export interface WebhookEventProps {
  eventId: string;
  messageId: string;
  targetStatus: WebhookTargetStatus;
  occurredAt: Date;
  processingStatus: WebhookProcessingStatus;
  attempts: number;
  lastError: string | null;
  receivedAt: Date;
  processedAt: Date | null;
}

/**
 * Domain entity representing a persisted provider webhook delivery/status event.
 * Persisted before processing to guarantee idempotency and durability.
 */
export class WebhookEvent {
  private props: WebhookEventProps;

  private constructor(props: WebhookEventProps) {
    this.props = props;
  }

  static createPending(params: {
    eventId: string;
    messageId: string;
    targetStatus: WebhookTargetStatus;
    occurredAt: Date;
    now: Date;
  }): WebhookEvent {
    return new WebhookEvent({
      eventId: params.eventId,
      messageId: params.messageId,
      targetStatus: params.targetStatus,
      occurredAt: params.occurredAt,
      processingStatus: WebhookProcessingStatus.PENDING,
      attempts: 0,
      lastError: null,
      receivedAt: params.now,
      processedAt: null,
    });
  }

  static rehydrate(props: WebhookEventProps): WebhookEvent {
    return new WebhookEvent({ ...props });
  }

  get eventId(): string {
    return this.props.eventId;
  }
  get messageId(): string {
    return this.props.messageId;
  }
  get targetStatus(): WebhookTargetStatus {
    return this.props.targetStatus;
  }
  get occurredAt(): Date {
    return this.props.occurredAt;
  }
  get processingStatus(): WebhookProcessingStatus {
    return this.props.processingStatus;
  }
  get attempts(): number {
    return this.props.attempts;
  }
  get lastError(): string | null {
    return this.props.lastError;
  }
  get receivedAt(): Date {
    return this.props.receivedAt;
  }
  get processedAt(): Date | null {
    return this.props.processedAt;
  }

  markProcessed(
    status: WebhookProcessingStatus.APPLIED | WebhookProcessingStatus.IGNORED_OUT_OF_ORDER,
    attempts: number,
    now: Date
  ): void {
    this.props.processingStatus = status;
    this.props.attempts = attempts;
    this.props.lastError = null;
    this.props.processedAt = now;
  }

  markDeadLettered(attempts: number, errorMessage: string, now: Date): void {
    this.props.processingStatus = WebhookProcessingStatus.DEAD_LETTERED;
    this.props.attempts = attempts;
    this.props.lastError = errorMessage;
    this.props.processedAt = now;
  }

  toSnapshot(): WebhookEventProps {
    return { ...this.props };
  }
}
