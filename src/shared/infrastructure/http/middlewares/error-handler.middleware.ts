import { NextFunction, Request, Response } from "express";
import { AppError } from "../../../domain/app-error";
import { LoggerPort } from "../../../ports/logger.port";
import { sendError } from "../response/http-response";

interface HttpBodyParserError {
  status?: number;
  type?: string;
}

/**
 * Global Express error-handling middleware.
 * Routes all operational, body-parser, and unexpected errors through `sendError`.
 */
export function createErrorHandlerMiddleware(logger: LoggerPort) {
  return (err: unknown, _req: Request, res: Response, _next: NextFunction): void => {
    const parserErr = err as HttpBodyParserError | undefined;

    if (err instanceof SyntaxError && parserErr?.status === 400) {
      logger.warn("client_error", {
        statusCode: 400,
        code: "INVALID_JSON",
        message: "Malformed JSON request payload",
      });
      sendError(res, {
        statusCode: 400,
        code: "INVALID_JSON",
        message: "Malformed JSON request payload",
      });
      return;
    }

    if (parserErr?.type === "entity.too.large" || parserErr?.status === 413) {
      logger.warn("client_error", {
        statusCode: 413,
        code: "PAYLOAD_TOO_LARGE",
        message: "Request payload exceeds maximum allowed size",
      });
      sendError(res, {
        statusCode: 413,
        code: "PAYLOAD_TOO_LARGE",
        message: "Request payload exceeds maximum allowed size",
      });
      return;
    }

    if (err instanceof AppError) {
      if (err.statusCode >= 500) {
        logger.error("operational_error", { code: err.code, message: err.message });
      } else {
        logger.warn("client_error", {
          statusCode: err.statusCode,
          code: err.code,
          message: err.message,
        });
      }

      sendError(res, {
        statusCode: err.statusCode,
        code: err.code,
        message: err.message,
        details: err.details,
      });
      return;
    }

    logger.error("unhandled_error", {
      errorName: err instanceof Error ? err.name : "UnknownError",
      errorMessage: err instanceof Error ? err.message : String(err),
    });

    sendError(res, {
      statusCode: 500,
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred",
    });
  };
}
