import { MessageNotFoundError } from "../domain/messaging.errors";
import { getMessageParamsSchema } from "../dto/get-message.dto";
import { MessageResponseDto, toMessageResponseDto } from "../dto/message-response.dto";
import { parseWithSchema } from "../dto/validation";
import { MessageRepositoryPort } from "../ports/message.repository.port";

export interface GetMessageByIdInput {
  tenantId: string;
  messageId: unknown;
}

export class GetMessageByIdUseCase {
  constructor(private readonly messageRepo: MessageRepositoryPort) {}

  async execute(input: GetMessageByIdInput): Promise<MessageResponseDto> {
    const params = parseWithSchema(
      getMessageParamsSchema,
      { messageId: input.messageId },
      "Path parameters"
    );

    const message = await this.messageRepo.findByIdForTenant(params.messageId, input.tenantId);
    if (!message) {
      throw new MessageNotFoundError(params.messageId);
    }

    return toMessageResponseDto(message);
  }
}
