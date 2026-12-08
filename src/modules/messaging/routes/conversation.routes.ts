import { Router } from "express";
import { requireTenantContext } from "../../../shared/infrastructure/http/middlewares/tenant-context.middleware";
import { MessageController } from "../controllers/message.controller";

export function createConversationRoutes(controller: MessageController): Router {
  const router = Router();
  router.get(
    "/conversations/:conversationId/messages",
    requireTenantContext,
    controller.listConversationMessages
  );
  return router;
}
