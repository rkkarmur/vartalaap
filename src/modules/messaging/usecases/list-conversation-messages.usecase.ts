import {
  decodeMessageCursor,
  listMessagesParamsSchema,
  listMessagesQuerySchema,
} from "../dto/list-messages.dto";
import { MessageResponseDto, toMessageResponseDto } from "../dto/message-response.dto";
import { parseWithSchema } from "../dto/validation";
import { MessageRepositoryPort } from "../ports/message.repository.port";

export interface ListConversationMessagesInput {
  tenantId: string;
  conversationId: unknown;
  limit?: unknown;
  cursor?: unknown;
}

export interface ListConversationMessagesOutput {
  data: MessageResponseDto[];
  pagination: {
    limit: number;
    hasMore: boolean;
    nextCursor: string | null;
  };
}

export class ListConversationMessagesUseCase {
  constructor(private readonly messageRepo: MessageRepositoryPort) {}

  async execute(input: ListConversationMessagesInput): Promise<ListConversationMessagesOutput> {
    const params = parseWithSchema(
      listMessagesParamsSchema,
      { conversationId: input.conversationId },
      "Path parameters"
    );

    const query = parseWithSchema(
      listMessagesQuerySchema,
      { limit: input.limit, cursor: input.cursor },
      "Query parameters"
    );

    const decodedCursor = query.cursor ? decodeMessageCursor(query.cursor) : undefined;

    const page = await this.messageRepo.listByConversation({
      tenantId: input.tenantId,
      conversationId: params.conversationId,
      limit: query.limit,
      cursor: decodedCursor,
    });

    return {
      data: page.items.map(toMessageResponseDto),
      pagination: {
        limit: query.limit,
        hasMore: page.hasMore,
        nextCursor: page.nextCursor,
      },
    };
  }
}
