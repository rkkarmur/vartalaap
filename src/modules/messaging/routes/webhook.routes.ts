import { Router } from "express";
import { WebhookController } from "../controllers/webhook.controller";

export function createWebhookRoutes(controller: WebhookController): Router {
  const router = Router();
  router.post("/webhooks/provider", controller.handleProviderWebhook);
  return router;
}
