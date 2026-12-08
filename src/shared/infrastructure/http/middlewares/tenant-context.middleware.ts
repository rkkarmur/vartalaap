import { NextFunction, Request, Response } from "express";
import { UnauthorizedError, ValidationError } from "../../../domain/app-error";

const TENANT_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export interface TenantAuthenticatedRequest extends Request {
  tenantId: string;
}

/**
 * Extracts and validates the `x-tenant-id` header as the authenticated tenant context.
 * In production, this header would be injected by an API gateway after verifying a JWT or API key.
 */
export function requireTenantContext(req: Request, _res: Response, next: NextFunction): void {
  const raw = req.header("x-tenant-id");
  if (raw === undefined || raw.trim().length === 0) {
    next(new UnauthorizedError("Missing required x-tenant-id header"));
    return;
  }

  const tenantId = raw.trim();
  if (!TENANT_ID_REGEX.test(tenantId)) {
    next(
      new ValidationError("Invalid x-tenant-id header format", [
        {
          field: "x-tenant-id",
          message: "Must be 1-64 characters matching ^[a-zA-Z0-9_-]+$",
        },
      ])
    );
    return;
  }

  (req as TenantAuthenticatedRequest).tenantId = tenantId;
  next();
}
