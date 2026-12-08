import { Router } from "express";
import { requireTenantContext } from "../../../shared/infrastructure/http/middlewares/tenant-context.middleware";
import { MessageController } from "../controllers/message.controller";

export function createMessageRoutes(controller: MessageController): Router {
  const router = Router();
  router.post("/messages", controller.createMessage);
  router.get("/messages/:messageId", requireTenantContext, controller.getMessageById);
  return router;
}
