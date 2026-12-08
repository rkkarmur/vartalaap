# Vartalaap — Multi-Tenant Messaging REST API

A production-structured Node.js + TypeScript REST API for a simplified multi-tenant messaging platform featuring **idempotent provider webhook ingestion**, **strict status-progression & out-of-order protection**, **stable cursor-based conversation pagination**, **tenant isolation**, **TypeORM persistence across SQL (SQLite / PostgreSQL / MySQL) and NoSQL (MongoDB)**, **OpenAPI / Swagger UI**, **in-process retry/backoff worker queue with Dead-Letter Queue (DLQ)**, and **Docker Compose**.

---

## 1. Architecture & Project Structure

The codebase follows **Modular Clean Architecture (Hexagonal / Ports & Adapters)** where dependencies point strictly inward toward `domain/` and `usecases/`:

```text
src/
├── app.ts                                      # Composition root (DI, Swagger, routes, error handling)
├── server.ts                                   # Process bootstrap & graceful shutdown
├── config/
│   └── env.ts                                  # Zod-validated environment configuration
├── shared/
│   ├── domain/
│   │   ├── app-error.ts                        # Typed HTTP-mapped error hierarchy (400/401/403/404/409/500)
│   │   └── correlation.ts                      # AsyncLocalStorage correlationId & tenantId context
│   ├── ports/
│   │   ├── clock.port.ts
│   │   ├── id-generator.port.ts
│   │   ├── logger.port.ts
│   │   └── metrics.port.ts
│   └── infrastructure/
│       ├── clock/system-clock.adapter.ts
│       ├── id/crypto-id-generator.adapter.ts
│       ├── logger/pino-logger.adapter.ts       # Structured JSON logs with PII/secret redaction
│       ├── metrics/in-memory-metrics.adapter.ts
│       └── http/
│           ├── middlewares/                    # correlationId, requestLogger, tenantContext, errorHandler
│           ├── response/http-response.ts       # Centralized sendSuccess, sendCreated, sendRawJson, sendError
│           └── swagger/openapi.ts              # OpenAPI 3.0.3 specification
└── modules/
    ├── health/                                 # /health & /metrics module
    │   ├── controllers/
    │   ├── dto/
    │   ├── infrastructure/
    │   ├── ports/
    │   ├── routes/
    │   └── usecases/
    └── messaging/                              # Core messaging & webhook module
        ├── domain/                             # Message, WebhookEvent, status-transition state machine
        ├── dto/                                # Zod schemas, cursor encoding, response mappers
        ├── ports/                              # Repository, UnitOfWork, and WebhookQueue ports
        ├── usecases/                           # Create, List, Get, IngestWebhook, ProcessWebhook
        ├── controllers/                        # MessageController, WebhookController
        ├── routes/                             # Express routers
        └── infrastructure/
            ├── persistence/typeorm/
            │   ├── data-source.ts              # Multi-driver TypeORM factory (sqlite | postgres | mysql | mongodb)
            │   ├── sql/                        # SQL entities, migrations, SQL repositories & UoW
            │   └── mongo/                      # MongoDB entities, indexes, Mongo repositories & UoW
            └── queue/
                └── in-process-webhook-queue.adapter.ts  # Retry/backoff worker + DLQ
```

Additional documentation:

- Docker & Compose guide: [`DOCKER.md`](./DOCKER.md)
- AI Agent & Architecture docs: [`AGENTS.md`](./AGENTS.md) and [`docs/ai/`](./docs/ai/)

---

## 2. Requirements & Package Manager

Defined in [`package.json`](./package.json):

- **Node.js**: `>=20.0.0` (verified on `v24.22.1`)
- **npm**: `>=10.0.0` (`"packageManager": "npm@11.19.1"`)

---

## 3. Quick Start (Local Reproducible Setup)

### Option A: Zero-Config Persistent SQLite (Default)

```bash
# 1. Install dependencies
npm install

# 2. Create local environment file (optional; defaults to SQLite ./data/vartalaap.sqlite)
cp .env.example .env

# 3. Run database migrations (reproducible schema setup)
npm run migration:run

# 4. Build and start (or use `npm run dev` for watch mode)
npm run build
npm start
```

Server starts at `http://localhost:3000`.
Data is persisted to `./data/vartalaap.sqlite` and survives server restarts.

### Option B: PostgreSQL, MySQL, or MongoDB via Docker Compose

See [`DOCKER.md`](./DOCKER.md) for full details. Quick commands:

```bash
# Start PostgreSQL + API on http://localhost:3000
docker compose up --build -d

# Start MySQL 8.4 + API on http://localhost:3002
docker compose --profile mysql up --build -d mysql api-mysql

# Start MongoDB 7 (NoSQL) + API on http://localhost:3001
docker compose --profile mongo up --build -d mongodb api-mongo
```

### Environment Variables

| Variable                        | Default                                                     | Description                                                                                                                            |
| ------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                    | `development`                                             | `development`, `test`, or `production`                                                                                           |
| `PORT`                        | `3000`                                                    | HTTP server port                                                                                                                       |
| `LOG_LEVEL`                   | `info`                                                    | Pino log level (`info`, `debug`, `warn`, `error`, `silent`)                                                                  |
| `DB_TYPE`                     | `sqlite`                                                  | ORM backend: `sqlite`, `postgres`, `mysql`, or `mongodb`                                                                         |
| `SQLITE_PATH`                 | `./data/vartalaap.sqlite`                                 | SQLite database file path                                                                                                              |
| `POSTGRES_URL`                | `postgres://vartalaap:vartalaap@localhost:5432/vartalaap` | PostgreSQL connection URL                                                                                                              |
| `MYSQL_URL`                   | `mysql://vartalaap:vartalaap@localhost:3306/vartalaap`    | MySQL connection URL                                                                                                                   |
| `MONGODB_URI`                 | `mongodb://localhost:27017/vartalaap`                     | MongoDB connection URI                                                                                                                 |
| `DB_RUN_MIGRATIONS_ON_START`  | `true`                                                    | Automatically runs pending SQL migrations on startup                                                                                   |
| `WEBHOOK_PROCESSING_MODE`     | `inline`                                                  | `inline` (persists event, runs retry queue, returns `200`) or `async` (persists event, enqueues background job, returns `202`) |
| `WEBHOOK_MAX_RETRIES`         | `3`                                                       | Retry count on transient/optimistic concurrency errors                                                                                 |
| `WEBHOOK_RETRY_BASE_DELAY_MS` | `50`                                                      | Exponential backoff base delay in milliseconds                                                                                         |

---

## 4. Swagger / OpenAPI Setup

Swagger UI is built directly into the Express app using `swagger-ui-express` and [`src/shared/infrastructure/http/swagger/openapi.ts`](./src/shared/infrastructure/http/swagger/openapi.ts).

Once the server is running:

1. Open **Interactive Swagger UI**: [`http://localhost:3000/docs`](http://localhost:3000/docs)
2. Download raw **OpenAPI 3.0.3 JSON**: [`http://localhost:3000/docs/json`](http://localhost:3000/docs/json)
3. To test tenant-protected endpoints (`GET /api/v1/messages/:messageId` and `GET /api/v1/conversations/:conversationId/messages`) in Swagger UI:
   - Click **Authorize** in the top-right corner of `/docs`.
   - Enter your tenant ID (e.g., `tenant-a`) into the `TenantHeader` (`x-tenant-id`) field and click **Authorize**.

---

## 5. Database Schema & ORM Design

TypeORM connects both relational (**SQLite**, **PostgreSQL**) and document (**MongoDB**) databases behind the same domain repository ports (`MessageRepositoryPort`, `WebhookEventRepositoryPort`, `UnitOfWorkPort`).

### Relational Schema (`InitialMessagingSchema1710000000000`)

#### `messages`

| Column                 | Type                            | Constraints / Notes                                        |
| ---------------------- | ------------------------------- | ---------------------------------------------------------- |
| `message_id`         | `varchar(128)`                | Primary key (`msg_<uuid>`)                               |
| `tenant_id`          | `varchar(64)`                 | Not null; tenant partition key                             |
| `conversation_id`    | `varchar(128)`                | Not null                                                   |
| `recipient_to`       | `varchar(32)`                 | Not null (E.164 recipient)                                 |
| `text`               | `text`                        | Not null (1–4096 chars)                                   |
| `status`             | `varchar(24)`                 | `QUEUED`, `SENT`, `DELIVERED`, `READ`, `FAILED`  |
| `version`            | `integer`                     | Optimistic concurrency version (starts at `1`)           |
| `last_event_id`      | `varchar(128)`                | Nullable; last webhook `eventId` that mutated status     |
| `status_occurred_at` | `timestamp` / `timestamptz` | Nullable; provider `occurredAt` of latest applied status |
| `sent_at`            | `timestamp` / `timestamptz` | Nullable                                                   |
| `delivered_at`       | `timestamp` / `timestamptz` | Nullable                                                   |
| `read_at`            | `timestamp` / `timestamptz` | Nullable                                                   |
| `failed_at`          | `timestamp` / `timestamptz` | Nullable                                                   |
| `created_at`         | `timestamp` / `timestamptz` | Not null                                                   |
| `updated_at`         | `timestamp` / `timestamptz` | Not null                                                   |

Indexes:

- `idx_messages_tenant_conv_created` on `(tenant_id, conversation_id, created_at, message_id)` — powers stable cursor pagination.
- `idx_messages_tenant_msg` on `(tenant_id, message_id)` — powers tenant-isolated single-message lookups.

#### `webhook_events`

| Column                | Type                            | Constraints / Notes                                                   |
| --------------------- | ------------------------------- | --------------------------------------------------------------------- |
| `event_id`          | `varchar(128)`                | Primary key (enforces DB-level idempotency)                           |
| `message_id`        | `varchar(128)`                | Foreign key → `messages(message_id)` (`ON DELETE CASCADE`)       |
| `target_status`     | `varchar(24)`                 | `SENT`, `DELIVERED`, `READ`, `FAILED`                         |
| `occurred_at`       | `timestamp` / `timestamptz` | Provider event timestamp                                              |
| `processing_status` | `varchar(32)`                 | `PENDING`, `APPLIED`, `IGNORED_OUT_OF_ORDER`, `DEAD_LETTERED` |
| `attempts`          | `integer`                     | Worker delivery attempts                                              |
| `last_error`        | `text`                        | Nullable; populated if dead-lettered                                  |
| `received_at`       | `timestamp` / `timestamptz` | Server ingestion timestamp                                            |
| `processed_at`      | `timestamp` / `timestamptz` | Nullable                                                              |

### MongoDB Collections (`DB_TYPE=mongodb`)

- `messages` collection with unique index `uq_messages_messageId` and compound index `idx_messages_tenant_conv_created`.
- `webhook_events` collection with unique index `uq_webhook_events_eventId` and index `idx_webhook_events_messageId`.

---

## 6. Status Transition Rules & Out-of-Order Handling

Implemented in [`src/modules/messaging/domain/message-status.ts`](./src/modules/messaging/domain/message-status.ts):

### Progression Rank

- `QUEUED (0)` → `SENT (1)` → `DELIVERED (2)` → `READ (3)`
- `FAILED` is a terminal failure state.

### Transition Matrix

| Current Status                  | Incoming `SENT`                | Incoming `DELIVERED`       | Incoming `READ`            | Incoming `FAILED`              |
| ------------------------------- | -------------------------------- | ---------------------------- | ---------------------------- | -------------------------------- |
| **`QUEUED`**            | Applied (`SENT`)               | Applied (`DELIVERED`)*     | Applied (`READ`)*          | Applied (`FAILED`)             |
| **`SENT`**              | Ignored (same status)            | Applied (`DELIVERED`)      | Applied (`READ`)*          | Applied (`FAILED`)             |
| **`DELIVERED`**         | **Ignored** (out-of-order) | Ignored (same status)        | Applied (`READ`)           | **Ignored** (out-of-order) |
| **`READ`** (terminal)   | **Ignored** (terminal)     | **Ignored** (terminal) | Ignored (same status)        | **Ignored** (terminal)     |
| **`FAILED`** (terminal) | **Ignored** (terminal)     | **Ignored** (terminal) | **Ignored** (terminal) | Ignored (same status)            |

*\*Forward skip transitions (e.g., `QUEUED -> DELIVERED`) are permitted when intermediate webhook events arrive late, and subsequent delayed lower-rank events (e.g., `SENT`) are safely ignored without moving the message backwards.*

---

## 7. API Endpoints, Response Contract & Examples

All HTTP responses are routed through the centralized sender in [`src/shared/infrastructure/http/response/http-response.ts`](./src/shared/infrastructure/http/response/http-response.ts) (enforced by ESLint — no direct `res.json()` calls in controllers or middlewares):

- **API Success Envelope** (`sendSuccess` / `sendCreated`): `{ "data": <payload>, "pagination"?: { limit, hasMore, nextCursor } }`
- **Error Envelope** (`sendError`): `{ "error": { "code": "<CODE>", "message": "<MESSAGE>", "details"?: [...], "correlationId": "<UUID>" } }`
- **System / Spec Endpoints** (`sendRawJson`): `GET /health` and `GET /docs/json` return standard health / OpenAPI 3.0.3 payloads directly.

### A. Create Message — `POST /api/v1/messages`

```bash
curl -s -X POST http://localhost:3000/api/v1/messages \
  -H "Content-Type: application/json" \
  -d '{
    "tenantId": "tenant-a",
    "conversationId": "conv-100",
    "to": "+919876543210",
    "text": "Your Order has shipped"
  }'
```

**Response (`201 Created`):**

```json
{
  "data": {
    "messageId": "msg_7b3c9f2a-1234-4abc-9def-0123456789ab",
    "tenantId": "tenant-a",
    "conversationId": "conv-100",
    "to": "+919876543210",
    "text": "Your Order has shipped",
    "status": "QUEUED",
    "version": 1,
    "lastEventId": null,
    "statusOccurredAt": null,
    "sentAt": null,
    "deliveredAt": null,
    "readAt": null,
    "failedAt": null,
    "createdAt": "2026-10-16T08:00:00.000Z",
    "updatedAt": "2026-10-16T08:00:00.000Z"
  }
}
```

### B. List Conversation Messages — `GET /api/v1/conversations/:conversationId/messages`

```bash
curl -s "http://localhost:3000/api/v1/conversations/conv-100/messages?limit=20" \
  -H "x-tenant-id: tenant-a"
```

**Response (`200 OK`):**

```json
{
  "data": [
    {
      "messageId": "msg_7b3c9f2a-1234-4abc-9def-0123456789ab",
      "tenantId": "tenant-a",
      "conversationId": "conv-100",
      "to": "+919876543210",
      "text": "Your Order has shipped",
      "status": "QUEUED",
      "version": 1,
      "lastEventId": null,
      "statusOccurredAt": null,
      "sentAt": null,
      "deliveredAt": null,
      "readAt": null,
      "failedAt": null,
      "createdAt": "2026-10-16T08:00:00.000Z",
      "updatedAt": "2026-10-16T08:00:00.000Z"
    }
  ],
  "pagination": {
    "limit": 20,
    "hasMore": false,
    "nextCursor": null
  }
}
```

Pass `cursor=<nextCursor>` when `hasMore` is `true` for deterministic keyset pagination ordered by `(createdAt ASC, messageId ASC)`.

### C. Provider Webhook — `POST /api/v1/webhooks/provider`

```bash
curl -s -X POST http://localhost:3000/api/v1/webhooks/provider \
  -H "Content-Type: application/json" \
  -d '{
    "eventId": "evt-001",
    "messageId": "msg_7b3c9f2a-1234-4abc-9def-0123456789ab",
    "status": "DELIVERED",
    "occurredAt": "2026-10-16T08:30:00.000Z"
  }'
```

**Response (`200 OK` in `inline` mode):**

```json
{
  "data": {
    "eventId": "evt-001",
    "messageId": "msg_7b3c9f2a-1234-4abc-9def-0123456789ab",
    "status": "DELIVERED",
    "duplicate": false,
    "outcome": "APPLIED",
    "currentMessageStatus": "DELIVERED"
  }
}
```

Replaying the same `eventId` returns `200 OK` with `"duplicate": true, "outcome": "DUPLICATE_IGNORED"`.
Sending an unknown `messageId` returns `404 Not Found` (`MESSAGE_NOT_FOUND`).

**Response (`202 Accepted` in `async` mode):**

```json
{
  "data": {
    "eventId": "evt-001",
    "messageId": "msg_7b3c9f2a-1234-4abc-9def-0123456789ab",
    "status": "DELIVERED",
    "duplicate": false,
    "outcome": "QUEUED_FOR_PROCESSING"
  }
}
```

### D. Get Message by ID — `GET /api/v1/messages/:messageId`

```bash
curl -s http://localhost:3000/api/v1/messages/msg_7b3c9f2a-1234-4abc-9def-0123456789ab \
  -H "x-tenant-id: tenant-a"
```

### E. Health & Metrics — `GET /health` and `GET /metrics`

```bash
curl -s http://localhost:3000/health
```

```json
{
  "status": "ok",
  "timestamp": "2026-10-16T08:35:00.000Z",
  "uptimeSeconds": 42,
  "database": {
    "status": "up",
    "driver": "sqlite",
    "latencyMs": 1
  }
}
```

```bash
curl -s http://localhost:3000/metrics
```

```json
{
  "data": {
    "messagesCreated": 12,
    "webhooksReceived": 25,
    "webhooksApplied": 18,
    "webhooksDuplicateIgnored": 4,
    "webhooksOutOfOrderIgnored": 2,
    "webhooksUnknownMessage": 1,
    "webhooksValidationFailed": 0,
    "webhooksRetries": 1,
    "webhooksDeadLettered": 0,
    "httpRequestsTotal": 50,
    "httpErrorsTotal": 0
  }
}
```

### Consistent Error Shape (`4xx` / `5xx`)

All operational, validation, body-parser, and unexpected errors flow through [`error-handler.middleware.ts`](./src/shared/infrastructure/http/middlewares/error-handler.middleware.ts) and `sendError()`:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Webhook payload validation failed",
    "details": [
      {
        "field": "status",
        "message": "status must be one of: SENT, DELIVERED, READ, FAILED"
      }
    ],
    "correlationId": "a7f2b5e4-..."
  }
}
```

| HTTP Status | Error Code | Trigger |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Invalid request body, query params, path params, or cursor |
| `400` | `INVALID_JSON` | Malformed JSON syntax in request body |
| `401` | `UNAUTHORIZED` | Missing `x-tenant-id` header on tenant-scoped endpoints |
| `403` | `FORBIDDEN` | `x-tenant-id` header mismatches `body.tenantId` on message creation |
| `404` | `MESSAGE_NOT_FOUND` | Unknown `messageId` or cross-tenant message lookup |
| `404` | `ROUTE_NOT_FOUND` | Unknown HTTP method or endpoint path |
| `409` | `OPTIMISTIC_LOCK_CONFLICT` | Concurrent version conflict if retries are exhausted |
| `413` | `PAYLOAD_TOO_LARGE` | Request body exceeds `256kb` JSON limit |
| `500` | `INTERNAL_SERVER_ERROR` | Unexpected unhandled error (internal details masked) |

---

## 8. Assumptions, Trade-offs & Limitations

### Key Assumptions

1. **Tenant Identity (`x-tenant-id`)**: For this exercise, the `x-tenant-id` header represents an authenticated tenant ID injected by an upstream API gateway after verifying a JWT or API key. Missing `x-tenant-id` on read endpoints returns `401 Unauthorized`; cross-tenant lookups return `404 Not Found` to prevent cross-tenant ID enumeration.
2. **Unknown `messageId` Strategy**: Webhooks referencing an unknown `messageId` intentionally return `404 MESSAGE_NOT_FOUND` rather than storing orphan events. If an upstream provider sends webhooks before `POST /api/v1/messages` completes, the `404` signals the provider to retry or alert on unmatched IDs.
3. **Logging & Privacy**: Pino structured logs attach `correlationId` and `tenantId`, mask recipient phone numbers (`***3210`), and redact `text`, `password`, `token`, and connection strings.

### Trade-offs & Limitations

1. **In-Process Queue vs External Broker**:
   - `InProcessWebhookQueueAdapter` persists `WebhookEvent` rows as `PENDING` in the database *before* queueing/acknowledging and executes retries with exponential backoff + an in-memory DLQ snapshot (plus `DEAD_LETTERED` DB state).
   - **Limitation**: In `WEBHOOK_PROCESSING_MODE=async`, if the Node.js process crashes mid-retry before completion, the in-memory timer is lost (though the `PENDING` row remains durable in `webhook_events` for a recovery sweeper).
2. **MongoDB Standalone Transactions**:
   - Single-node MongoDB instances do not support multi-document ACID transactions (replica sets are required). Therefore, `TypeOrmMongoUnitOfWork` uses atomic single-document optimistic locking (`findOneAndUpdate` on `{ messageId, version }`) rather than multi-document transactions.

---

## 9. Scaling Design for High Throughput

To evolve this service to tens of thousands of messages/webhooks per second:

1. **Dedicated Message Broker (Kafka / Amazon SQS / RabbitMQ)**:
   - `POST /api/v1/webhooks/provider` persists or atomically checks dedup cache, writes to an **Outbox** or publishes directly to a partitioned topic keyed by `messageId` (or `tenantId:messageId`) so events for the same message are processed sequentially per partition while scaling consumers horizontally.
   - Native broker DLQs and visibility timeouts replace `InProcessWebhookQueueAdapter`.
2. **Distributed Database & Partitioning**:
   - Move from SQLite to **sharded/partitioned PostgreSQL (Citus / hash-partitioned by `tenant_id`)** or **Cassandra / DynamoDB** (`PK = (tenant_id, conversation_id)`, `CK = (created_at, message_id)`), keeping keyset pagination `O(log N)` at billions of rows.
3. **Fast Deduplication Cache**:
   - Put a **Redis** `SETNX eventId` TTL cache in front of the primary DB unique constraint to absorb massive webhook retry storms while retaining the DB unique index as the source of truth.
4. **Read/Write Separation & Observability**:
   - Export metrics via Prometheus `/metrics` OpenMetrics format and OpenTelemetry traces across API gateway, broker, and workers.

---

## 10. Running Tests & Quality Checks

```bash
npm run typecheck   # TypeScript strict type checking
npm run lint        # ESLint static analysis (including centralized response sender rule)
npm run build       # Compile to dist/
npm test            # Run unit and SQLite HTTP integration tests (Vitest + Supertest)
RUN_DOCKER_E2E=true npm run test:docker  # Run live E2E tests against Docker MySQL & MongoDB
```
