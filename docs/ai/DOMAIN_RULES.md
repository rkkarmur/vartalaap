# Domain Rules & Invariants

## 1. Message Status Progression (`evaluateStatusTransition`)

Allowed statuses: `QUEUED`, `SENT`, `DELIVERED`, `READ`, `FAILED`.

- Initial status on `POST /api/v1/messages` is always `QUEUED` with `version = 1`.
- Positive progression rank:
  - `QUEUED (0) < SENT (1) < DELIVERED (2) < READ (3)`
- Rules:
  1. `READ` and `FAILED` are **terminal** states; no subsequent webhook event may alter them.
  2. Forward transitions (`rank(next) > rank(current)`) are allowed, including skipped intermediate steps (e.g., `QUEUED -> DELIVERED` if `DELIVERED` arrives before `SENT`).
  3. Regressive transitions (e.g., `READ -> SENT`, `DELIVERED -> SENT`) are ignored (`IGNORED_OUT_OF_ORDER`).
  4. Duplicate/same-status transitions (`SENT -> SENT` with a new `eventId`) are ignored without changing message state or version.
  5. `FAILED` is allowed only from `QUEUED` or `SENT`. Once `DELIVERED` or `READ`, a delayed `FAILED` webhook is ignored as out-of-order.

## 2. Webhook Idempotency & Persistence Order

1. Payload is validated via `providerWebhookSchema` (`400` on invalid payload).
2. Existing `eventId` is checked; if found, returns `200` with `duplicate: true, outcome: "DUPLICATE_IGNORED"`.
3. Target `messageId` is checked; if missing, returns `404 MESSAGE_NOT_FOUND`.
4. `WebhookEvent` is persisted in `PENDING` state with a unique constraint on `eventId` **before** dispatching or acknowledging.
5. Worker executes `ProcessWebhookEventUseCase` inside `UnitOfWorkPort.runInTransaction(...)` with optimistic version checking (`expectedVersion`).

## 3. Tenant Isolation

- `GET /api/v1/conversations/:conversationId/messages` and `GET /api/v1/messages/:messageId` require `x-tenant-id`.
- Missing `x-tenant-id` returns `401 UNAUTHORIZED`.
- Accessing a message belonging to another tenant returns `404 MESSAGE_NOT_FOUND` to avoid leaking message existence across tenants.
- If `x-tenant-id` is sent on `POST /api/v1/messages` and differs from `body.tenantId`, the API returns `403 FORBIDDEN`.
