import { Response } from "express";
import { ErrorDetail } from "../../../domain/app-error";
import { getCorrelationContext } from "../../../domain/correlation";

export interface PaginationMeta {
  limit: number;
  hasMore: boolean;
  nextCursor: string | null;
}

export interface SuccessEnvelope<T> {
  data: T;
  pagination?: PaginationMeta;
}

export interface ErrorEnvelope {
  error: {
    code: string;
    message: string;
    details?: ErrorDetail[];
    correlationId?: string;
  };
}

export interface SendSuccessOptions {
  statusCode?: number;
  pagination?: PaginationMeta;
}

export interface SendErrorParams {
  statusCode: number;
  code: string;
  message: string;
  details?: ErrorDetail[];
  correlationId?: string;
}

/**
 * Centralized HTTP success response sender.
 * All API endpoints must send JSON responses through this helper rather than calling `res.json()` directly.
 */
export function sendSuccess<T>(res: Response, data: T, options?: SendSuccessOptions): void {
  const statusCode = options?.statusCode ?? 200;
  const body: SuccessEnvelope<T> = {
    data,
    ...(options?.pagination ? { pagination: options.pagination } : {}),
  };
  res.status(statusCode).json(body);
}

/**
 * Sends a 201 Created envelope (`{ data }`).
 */
export function sendCreated<T>(res: Response, data: T): void {
  sendSuccess(res, data, { statusCode: 201 });
}

/**
 * Sends a raw JSON payload (reserved for standard system/spec endpoints such as `/health` and `/docs/json`).
 */
export function sendRawJson<T extends object>(res: Response, statusCode: number, payload: T): void {
  res.status(statusCode).json(payload);
}

/**
 * Centralized HTTP error response sender.
 * Ensures every 4xx/5xx response uses a consistent `{ error: { code, message, details?, correlationId } }` envelope.
 */
export function sendError(res: Response, params: SendErrorParams): void {
  const correlationId = params.correlationId ?? getCorrelationContext()?.correlationId;
  const body: ErrorEnvelope = {
    error: {
      code: params.code,
      message: params.message,
      ...(params.details && params.details.length > 0 ? { details: params.details } : {}),
      ...(correlationId ? { correlationId } : {}),
    },
  };
  res.status(params.statusCode).json(body);
}
