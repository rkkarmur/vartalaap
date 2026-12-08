export type LogMeta = Record<string, unknown>;

/**
 * Structured logger port. Implementations must automatically inject correlationId
 * and redact secrets or sensitive message contents.
 */
export interface LoggerPort {
  info(message: string, meta?: LogMeta): void;
  warn(message: string, meta?: LogMeta): void;
  error(message: string, meta?: LogMeta): void;
  debug(message: string, meta?: LogMeta): void;
}
