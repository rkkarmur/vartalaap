# Architecture Specification

## Dependency Rule

Dependencies strictly point **inward**:

```text
infrastructure / controllers / routes
              │
              ▼
          usecases  ──────►  ports (interfaces)
              │
              ▼
           domain (entities, state machine, typed errors)
```

- `domain/` must never import Express, TypeORM, Pino, or environment config.
- `usecases/` depend only on `ports/`, `dto/`, `domain/`, and `shared/ports/`.
- `controllers/` and `routes/` are thin HTTP adapters: extract request inputs, invoke a single use case, and delegate all HTTP responses to the centralized response sender (`src/shared/infrastructure/http/response/http-response.ts`). Direct `res.json()` / `res.send()` calls outside `http-response.ts` are forbidden by ESLint.
- All errors flow through `createErrorHandlerMiddleware` and `sendError()` in `http-response.ts`.
- `app.ts` is the composition root that selects SQL or NoSQL TypeORM repositories based on `AppConfig.DB_TYPE`.

## Module Layout

- `src/modules/messaging/`
  - `domain/` — `Message`, `WebhookEvent`, `evaluateStatusTransition`, `MessageNotFoundError`, `TenantMismatchError`
  - `dto/` — Zod request validation schemas, cursor encoder/decoder, response mappers
  - `ports/` — `MessageRepositoryPort`, `WebhookEventRepositoryPort`, `UnitOfWorkPort`, `WebhookQueuePort`
  - `usecases/` — `CreateMessageUseCase`, `ListConversationMessagesUseCase`, `GetMessageByIdUseCase`, `IngestProviderWebhookUseCase`, `ProcessWebhookEventUseCase`
  - `controllers/` — `MessageController`, `WebhookController`
  - `routes/` — `createMessageRoutes`, `createConversationRoutes`, `createWebhookRoutes`
  - `infrastructure/persistence/typeorm/` — `sql/` (SQLite & PostgreSQL) and `mongo/` (MongoDB)
  - `infrastructure/queue/` — `InProcessWebhookQueueAdapter` (exponential backoff retries + DLQ)
- `src/modules/health/`
  - `ports/database-health.port.ts`, `usecases/check-health.usecase.ts`, `controllers/health.controller.ts`, `routes/health.routes.ts`, `infrastructure/typeorm-database-health.adapter.ts`
- `src/shared/`
  - `domain/` — `AppError` hierarchy, `AsyncLocalStorage` correlation store
  - `ports/` — `LoggerPort`, `MetricsPort`, `IdGeneratorPort`, `ClockPort`
  - `infrastructure/` — Pino redacting logger, in-memory metrics, Express middlewares, OpenAPI/Swagger document
