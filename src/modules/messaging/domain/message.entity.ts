import {
  evaluateStatusTransition,
  MessageStatus,
  TransitionDecision,
  WebhookTargetStatus,
} from "./message-status";

export interface MessageProps {
  messageId: string;
  tenantId: string;
  conversationId: string;
  to: string;
  text: string;
  status: MessageStatus;
  version: number;
  lastEventId: string | null;
  statusOccurredAt: Date | null;
  sentAt: Date | null;
  deliveredAt: Date | null;
  readAt: Date | null;
  failedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Rich domain entity representing a tenant-scoped outbound message.
 */
export class Message {
  private props: MessageProps;

  private constructor(props: MessageProps) {
    this.props = props;
  }

  static createNew(params: {
    messageId: string;
    tenantId: string;
    conversationId: string;
    to: string;
    text: string;
    now: Date;
  }): Message {
    return new Message({
      messageId: params.messageId,
      tenantId: params.tenantId,
      conversationId: params.conversationId,
      to: params.to,
      text: params.text,
      status: MessageStatus.QUEUED,
      version: 1,
      lastEventId: null,
      statusOccurredAt: null,
      sentAt: null,
      deliveredAt: null,
      readAt: null,
      failedAt: null,
      createdAt: params.now,
      updatedAt: params.now,
    });
  }

  static rehydrate(props: MessageProps): Message {
    return new Message({ ...props });
  }

  get messageId(): string {
    return this.props.messageId;
  }
  get tenantId(): string {
    return this.props.tenantId;
  }
  get conversationId(): string {
    return this.props.conversationId;
  }
  get to(): string {
    return this.props.to;
  }
  get text(): string {
    return this.props.text;
  }
  get status(): MessageStatus {
    return this.props.status;
  }
  get version(): number {
    return this.props.version;
  }
  get lastEventId(): string | null {
    return this.props.lastEventId;
  }
  get statusOccurredAt(): Date | null {
    return this.props.statusOccurredAt;
  }
  get sentAt(): Date | null {
    return this.props.sentAt;
  }
  get deliveredAt(): Date | null {
    return this.props.deliveredAt;
  }
  get readAt(): Date | null {
    return this.props.readAt;
  }
  get failedAt(): Date | null {
    return this.props.failedAt;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }
  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  applyWebhookStatus(params: {
    eventId: string;
    status: WebhookTargetStatus;
    occurredAt: Date;
    now: Date;
  }): TransitionDecision {
    const decision = evaluateStatusTransition(this.props.status, params.status);
    if (!decision.allowed) {
      return decision;
    }

    this.props.status = params.status;
    this.props.lastEventId = params.eventId;
    this.props.statusOccurredAt = params.occurredAt;
    this.props.updatedAt = params.now;

    switch (params.status) {
      case MessageStatus.SENT:
        this.props.sentAt = this.props.sentAt ?? params.occurredAt;
        break;
      case MessageStatus.DELIVERED:
        this.props.deliveredAt = this.props.deliveredAt ?? params.occurredAt;
        break;
      case MessageStatus.READ:
        this.props.readAt = this.props.readAt ?? params.occurredAt;
        break;
      case MessageStatus.FAILED:
        this.props.failedAt = this.props.failedAt ?? params.occurredAt;
        break;
    }

    return decision;
  }

  toSnapshot(): MessageProps {
    return { ...this.props };
  }
}
