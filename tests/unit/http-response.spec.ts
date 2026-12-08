import { NextFunction, Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { ValidationError } from "../../src/shared/domain/app-error";
import { runWithCorrelation } from "../../src/shared/domain/correlation";
import { createErrorHandlerMiddleware } from "../../src/shared/infrastructure/http/middlewares/error-handler.middleware";
import {
  sendCreated,
  sendError,
  sendRawJson,
  sendSuccess,
} from "../../src/shared/infrastructure/http/response/http-response";
import { LoggerPort } from "../../src/shared/ports/logger.port";

function createMockResponse() {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const res = { status, json } as unknown as Response;
  return { res, status, json };
}

function createMockLogger(): LoggerPort {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  };
}

describe("Centralized HTTP Response & Error Sender", () => {
  it("sendSuccess and sendCreated wrap payloads in consistent { data, pagination? } envelopes", () => {
    const r1 = createMockResponse();
    sendCreated(r1.res, { messageId: "msg_1" });
    expect(r1.status).toHaveBeenCalledWith(201);
    expect(r1.json).toHaveBeenCalledWith({ data: { messageId: "msg_1" } });

    const r2 = createMockResponse();
    sendSuccess(r2.res, [{ id: 1 }], {
      pagination: { limit: 20, hasMore: false, nextCursor: null },
    });
    expect(r2.status).toHaveBeenCalledWith(200);
    expect(r2.json).toHaveBeenCalledWith({
      data: [{ id: 1 }],
      pagination: { limit: 20, hasMore: false, nextCursor: null },
    });

    const r3 = createMockResponse();
    sendRawJson(r3.res, 503, { status: "degraded" });
    expect(r3.status).toHaveBeenCalledWith(503);
    expect(r3.json).toHaveBeenCalledWith({ status: "degraded" });
  });

  it("sendError includes correlationId from AsyncLocalStorage and omits empty details", () => {
    const { res, status, json } = createMockResponse();

    runWithCorrelation({ correlationId: "corr-123" }, () => {
      sendError(res, {
        statusCode: 404,
        code: "MESSAGE_NOT_FOUND",
        message: "Not found",
      });
    });

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith({
      error: {
        code: "MESSAGE_NOT_FOUND",
        message: "Not found",
        correlationId: "corr-123",
      },
    });
  });

  it("error handler middleware routes AppError, SyntaxError, 413 PayloadTooLarge, and unknown errors through sendError", () => {
    const logger = createMockLogger();
    const middleware = createErrorHandlerMiddleware(logger);
    const req = {} as Request;
    const next = vi.fn() as NextFunction;

    // AppError
    const rApp = createMockResponse();
    middleware(
      new ValidationError("Bad input", [{ field: "text", message: "Required" }]),
      req,
      rApp.res,
      next
    );
    expect(rApp.status).toHaveBeenCalledWith(400);
    expect(rApp.json).toHaveBeenCalledWith({
      error: {
        code: "VALIDATION_ERROR",
        message: "Bad input",
        details: [{ field: "text", message: "Required" }],
      },
    });

    // Malformed JSON SyntaxError
    const rSyntax = createMockResponse();
    const syntaxErr = Object.assign(new SyntaxError("Unexpected token"), { status: 400 });
    middleware(syntaxErr, req, rSyntax.res, next);
    expect(rSyntax.status).toHaveBeenCalledWith(400);
    expect(rSyntax.json).toHaveBeenCalledWith({
      error: {
        code: "INVALID_JSON",
        message: "Malformed JSON request payload",
      },
    });

    // Payload too large (413)
    const rLarge = createMockResponse();
    middleware({ type: "entity.too.large", status: 413 }, req, rLarge.res, next);
    expect(rLarge.status).toHaveBeenCalledWith(413);
    expect(rLarge.json).toHaveBeenCalledWith({
      error: {
        code: "PAYLOAD_TOO_LARGE",
        message: "Request payload exceeds maximum allowed size",
      },
    });

    // Unknown Error -> safe 500 without leaking internal stack/message
    const rUnknown = createMockResponse();
    middleware(new Error("Secret DB connection string leaked"), req, rUnknown.res, next);
    expect(rUnknown.status).toHaveBeenCalledWith(500);
    expect(rUnknown.json).toHaveBeenCalledWith({
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "An unexpected error occurred",
      },
    });
  });
});
