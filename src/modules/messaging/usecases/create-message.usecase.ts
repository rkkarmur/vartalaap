import { ClockPort } from "../../../shared/ports/clock.port";
import { IdGeneratorPort } from "../../../shared/ports/id-generator.port";
import { LoggerPort } from "../../../shared/ports/logger.port";
import { MetricsPort } from "../../../shared/ports/metrics.port";
import { Message } from "../domain/message.entity";
import { TenantMismatchError } from "../domain/messaging.errors";
import { CreateMessageDto, createMessageSchema } from "../dto/create-message.dto";
import { MessageResponseDto, toMessageResponseDto } from "../dto/message-response.dto";
import { parseWithSchema } from "../dto/validation";
import { MessageRepositoryPort } from "../ports/message.repository.port";

export interface CreateMessageInput {
  payload: unknown;
  headerTenantId?: string;
}

export class CreateMessageUseCase {
  constructor(
    private readonly messageRepo: MessageRepositoryPort,
    private readonly idGenerator: IdGeneratorPort,
    private readonly clock: ClockPort,
    private readonly logger: LoggerPort,
    private readonly metrics: MetricsPort
  ) {}

  async execute(input: CreateMessageInput): Promise<MessageResponseDto> {
    const dto: CreateMessageDto = parseWithSchema(
      createMessageSchema,
      input.payload,
      "Create message payload"
    );

    if (input.headerTenantId && input.headerTenantId !== dto.tenantId) {
      throw new TenantMismatchError();
    }

    const message = Message.createNew({
      messageId: this.idGenerator.generateMessageId(),
      tenantId: dto.tenantId,
      conversationId: dto.conversationId,
      to: dto.to,
      text: dto.text,
      now: this.clock.now(),
    });

    const saved = await this.messageRepo.create(message);
    this.metrics.increment("messagesCreated");
    this.logger.info("message_created", {
      messageId: saved.messageId,
      tenantId: saved.tenantId,
      conversationId: saved.conversationId,
      status: saved.status,
      to: saved.to,
    });

    return toMessageResponseDto(saved);
  }
}
