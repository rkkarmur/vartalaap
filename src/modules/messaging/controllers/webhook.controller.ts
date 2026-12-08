import { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../../shared/infrastructure/http/response/http-response";
import { IngestProviderWebhookUseCase } from "../usecases/ingest-provider-webhook.usecase";

export class WebhookController {
  constructor(private readonly ingestProviderWebhookUseCase: IngestProviderWebhookUseCase) {}

  handleProviderWebhook = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.ingestProviderWebhookUseCase.execute(req.body);
      sendSuccess(res, result.data, { statusCode: result.httpStatus });
    } catch (err) {
      next(err);
    }
  };
}
