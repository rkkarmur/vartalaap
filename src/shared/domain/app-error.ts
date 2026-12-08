export interface ErrorDetail {
  field?: string;
  message: string;
}

/**
 * Base typed application error for predictable HTTP status mapping without leaking internals.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: ErrorDetail[];
  public readonly isOperational: boolean;

  constructor(params: {
    statusCode: number;
    code: string;
    message: string;
    details?: ErrorDetail[];
    isOperational?: boolean;
  }) {
    super(params.message);
    this.name = new.target.name;
    this.statusCode = params.statusCode;
    this.code = params.code;
    this.details = params.details;
    this.isOperational = params.isOperational ?? true;
    Error.captureStackTrace?.(this, new.target);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: ErrorDetail[]) {
    super({ statusCode: 400, code: "VALIDATION_ERROR", message, details });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Missing or invalid tenant authentication context") {
    super({ statusCode: 401, code: "UNAUTHORIZED", message });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "Forbidden tenant access") {
    super({ statusCode: 403, code: "FORBIDDEN", message });
  }
}

export class NotFoundError extends AppError {
  constructor(code: string, message: string) {
    super({ statusCode: 404, code, message });
  }
}

export class ConflictError extends AppError {
  constructor(code: string, message: string) {
    super({ statusCode: 409, code, message });
  }
}

export class OptimisticLockError extends AppError {
  constructor(message = "Concurrent modification detected on message record") {
    super({ statusCode: 409, code: "OPTIMISTIC_LOCK_CONFLICT", message });
  }
}
