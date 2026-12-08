import { NextFunction, Request, Response } from "express";
import { LoggerPort } from "../../../ports/logger.port";
import { MetricsPort } from "../../../ports/metrics.port";

export function createRequestLoggerMiddleware(logger: LoggerPort, metrics: MetricsPort) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const startedAt = Date.now();
    metrics.increment("httpRequestsTotal");

    res.on("finish", () => {
      const durationMs = Date.now() - startedAt;
      if (res.statusCode >= 500) {
        metrics.increment("httpErrorsTotal");
      }
      logger.info("http_request_completed", {
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs,
      });
    });

    next();
  };
}
