import { ForbiddenError, NotFoundError } from "../../../shared/domain/app-error";

export class MessageNotFoundError extends NotFoundError {
  constructor(messageId: string) {
    super("MESSAGE_NOT_FOUND", `Message '${messageId}' was not found`);
  }
}

export class TenantMismatchError extends ForbiddenError {
  constructor() {
    super("Body tenantId does not match authenticated x-tenant-id header");
  }
}
