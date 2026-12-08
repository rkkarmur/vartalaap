import { NextFunction, Request, Response } from "express";
import { runWithCorrelation } from "../../../domain/correlation";
import { IdGeneratorPort } from "../../../ports/id-generator.port";

export function createCorrelationIdMiddleware(idGenerator: IdGeneratorPort) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const headerValue = req.header("x-correlation-id");
    const correlationId =
      headerValue && headerValue.trim().length > 0 && headerValue.length <= 128
        ? headerValue.trim()
        : idGenerator.generateCorrelationId();

    const tenantHeader = req.header("x-tenant-id")?.trim();
    res.setHeader("x-correlation-id", correlationId);

    runWithCorrelation({ correlationId, tenantId: tenantHeader || undefined }, () => {
      next();
    });
  };
}
