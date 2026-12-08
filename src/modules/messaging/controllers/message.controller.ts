import { NextFunction, Request, Response } from "express";
import { TenantAuthenticatedRequest } from "../../../shared/infrastructure/http/middlewares/tenant-context.middleware";
import {
  sendCreated,
  sendSuccess,
} from "../../../shared/infrastructure/http/response/http-response";
import { CreateMessageUseCase } from "../usecases/create-message.usecase";
import { GetMessageByIdUseCase } from "../usecases/get-message-by-id.usecase";
import { ListConversationMessagesUseCase } from "../usecases/list-conversation-messages.usecase";

export class MessageController {
  constructor(
    private readonly createMessageUseCase: CreateMessageUseCase,
    private readonly getMessageByIdUseCase: GetMessageByIdUseCase,
    private readonly listConversationMessagesUseCase: ListConversationMessagesUseCase
  ) {}

  createMessage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const headerTenantId = req.header("x-tenant-id")?.trim() || undefined;
      const result = await this.createMessageUseCase.execute({
        payload: req.body,
        headerTenantId,
      });
      sendCreated(res, result);
    } catch (err) {
      next(err);
    }
  };

  getMessageById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const tenantReq = req as TenantAuthenticatedRequest;
      const result = await this.getMessageByIdUseCase.execute({
        tenantId: tenantReq.tenantId,
        messageId: req.params.messageId,
      });
      sendSuccess(res, result);
    } catch (err) {
      next(err);
    }
  };

  listConversationMessages = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const tenantReq = req as TenantAuthenticatedRequest;
      const result = await this.listConversationMessagesUseCase.execute({
        tenantId: tenantReq.tenantId,
        conversationId: req.params.conversationId,
        limit: req.query.limit,
        cursor: req.query.cursor,
      });
      sendSuccess(res, result.data, { pagination: result.pagination });
    } catch (err) {
      next(err);
    }
  };
}
