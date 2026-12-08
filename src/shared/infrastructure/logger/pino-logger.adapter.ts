import pino, { Logger as PinoInstance } from "pino";
import { getCorrelationContext } from "../../domain/correlation";
import { LoggerPort, LogMeta } from "../../ports/logger.port";

const REDACTED_KEYS = new Set([
  "text",
  "body",
  "password",
  "secret",
  "token",
  "authorization",
  "postgres_url",
  "mongodb_uri",
  "connectionstring",
  "api_key",
  "apikey",
]);

function sanitizeMeta(meta?: LogMeta): LogMeta | undefined {
  if (!meta) return undefined;
  const sanitized: LogMeta = {};
  for (const [key, value] of Object.entries(meta)) {
    if (REDACTED_KEYS.has(key.toLowerCase())) {
      sanitized[key] = "[REDACTED]";
    } else if (key.toLowerCase() === "to" && typeof value === "string") {
      sanitized[key] = value.length > 4 ? `***${value.slice(-4)}` : "***";
    } else if (value && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date)) {
      sanitized[key] = sanitizeMeta(value as LogMeta);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

/**
 * Structured Pino logger adapter that automatically attaches correlationId
 * and redacts secrets, recipient phone numbers, and message body content.
 */
export class PinoLoggerAdapter implements LoggerPort {
  private readonly logger: PinoInstance;

  constructor(level: string, silent = false) {
    this.logger = pino({
      level: silent ? "silent" : level,
      base: { service: "vartalaap-messaging-api" },
      timestamp: pino.stdTimeFunctions.isoTime,
      redact: {
        paths: ["req.headers.authorization", "*.password", "*.secret", "*.token", "*.text"],
        censor: "[REDACTED]",
      },
    });
  }

  private buildPayload(meta?: LogMeta): LogMeta {
    const ctx = getCorrelationContext();
    return {
      ...(ctx?.correlationId ? { correlationId: ctx.correlationId } : {}),
      ...(ctx?.tenantId ? { tenantId: ctx.tenantId } : {}),
      ...sanitizeMeta(meta),
    };
  }

  info(message: string, meta?: LogMeta): void {
    this.logger.info(this.buildPayload(meta), message);
  }

  warn(message: string, meta?: LogMeta): void {
    this.logger.warn(this.buildPayload(meta), message);
  }

  error(message: string, meta?: LogMeta): void {
    this.logger.error(this.buildPayload(meta), message);
  }

  debug(message: string, meta?: LogMeta): void {
    this.logger.debug(this.buildPayload(meta), message);
  }
}
