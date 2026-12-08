# Database & ORM Guide (SQL + NoSQL)

This project uses **TypeORM** behind repository ports (`MessageRepositoryPort`, `WebhookEventRepositoryPort`, `UnitOfWorkPort`) to support both relational SQL databases (**SQLite**, **PostgreSQL**, **MySQL**) and document NoSQL databases (**MongoDB**) without changing domain or use-case code.

## Driver Selection (`DB_TYPE`)

- `DB_TYPE=sqlite` (default): Uses `sqlite3` with TypeORM SQL repositories (`sql/`), WAL mode, foreign keys enabled, and TypeORM migrations.
- `DB_TYPE=postgres`: Uses `pg` with TypeORM SQL repositories (`sql/`) and TypeORM migrations (`InitialMessagingSchema1710000000000`).
- `DB_TYPE=mysql`: Uses `mysql2` (`timezone: "Z"`, `datetime(3)` precision, `allowPublicKeyRetrieval: true`) with TypeORM SQL repositories (`sql/`) and TypeORM migrations.
- `DB_TYPE=mongodb`: Uses `mongodb` with TypeORM MongoDB repositories (`mongo/`), creating unique/compound collection indexes automatically at startup.

## Concurrency & Idempotency Mechanisms

- **Idempotency**:
  - SQL: `event_id` is primary key on `webhook_events`; `insertIdempotently` catches SQLite (`SQLITE_CONSTRAINT` / errno 19), MySQL (`ER_DUP_ENTRY` / errno 1062), and PostgreSQL (`23505`) unique violations.
  - MongoDB: Unique index `uq_webhook_events_eventId` on `eventId`; `insertIdempotently` catches duplicate key error (`11000`).
- **Optimistic Concurrency**:
  - SQL: `UPDATE messages SET ..., version = version + 1 WHERE message_id = :id AND version = :expectedVersion`.
  - MongoDB: `findOneAndUpdate({ messageId, version: expectedVersion }, { $set: ..., $inc: { version: 1 } })`.
  - Zero affected rows/documents throws `OptimisticLockError`, triggering exponential backoff retries in `InProcessWebhookQueueAdapter`.
