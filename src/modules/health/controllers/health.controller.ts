import { NextFunction, Request, Response } from "express";
import {
  sendRawJson,
  sendSuccess,
} from "../../../shared/infrastructure/http/response/http-response";
import { MetricsPort } from "../../../shared/ports/metrics.port";
import { CheckHealthUseCase } from "../usecases/check-health.usecase";

export class HealthController {
  constructor(
    private readonly checkHealthUseCase: CheckHealthUseCase,
    private readonly metrics: MetricsPort
  ) {}

  getHealth = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.checkHealthUseCase.execute();
      sendRawJson(res, result.httpStatus, result.body);
    } catch (err) {
      next(err);
    }
  };

  getMetrics = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      sendSuccess(res, this.metrics.getSnapshot());
    } catch (err) {
      next(err);
    }
  };
}
