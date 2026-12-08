# Testing Conventions

Tests use **Vitest** and **Supertest**, organized into:

- `tests/unit/` — Pure domain state machine (`message-status.spec.ts`) and worker queue retry/DLQ tests (`webhook-queue.spec.ts`).
- `tests/integration/` — Full Express + TypeORM + SQLite file-backed HTTP integration tests (`messaging.api.spec.ts`), verifying:
  - Message creation, validation (4xx), and persistence across full server/database restart.
  - Stable chronological cursor pagination and strict tenant isolation (`x-tenant-id`).
  - Idempotent webhook ingestion (`eventId` deduplication).
  - Out-of-order and terminal state protection (`READ -> SENT`, `DELIVERED -> FAILED`, `QUEUED -> DELIVERED -> SENT`).
  - Unknown `messageId` (`404`), malformed JSON (`400`), missing `x-tenant-id` (`401`).
  - Async mode (`202 Accepted`) + background worker completion.
  - `/health`, `/metrics`, and `/docs/json` Swagger OpenAPI verification.

Each integration test suite creates an isolated temporary SQLite directory and destroys the `ApplicationContainer` in `afterAll` / `afterEach`.
