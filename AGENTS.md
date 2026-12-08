# AI Agent & Developer Guide

This repository follows **Modular Clean Architecture (Ports & Adapters)** in TypeScript + Node.js.
Before modifying code, review the structured AI reference documents under [`docs/ai/`](./docs/ai/):

- [`docs/ai/ARCHITECTURE.md`](./docs/ai/ARCHITECTURE.md) — Layering, dependency direction, inner module structure, and DI wiring.
- [`docs/ai/DOMAIN_RULES.md`](./docs/ai/DOMAIN_RULES.md) — Message lifecycle state machine, out-of-order rules, idempotency, and tenant isolation invariants.
- [`docs/ai/DATABASE_ORM.md`](./docs/ai/DATABASE_ORM.md) — TypeORM SQL (SQLite/PostgreSQL) and NoSQL (MongoDB) adapters, migrations, and optimistic concurrency.
- [`docs/ai/TESTING_CONVENTIONS.md`](./docs/ai/TESTING_CONVENTIONS.md) — Vitest test layout, isolation rules, and verification commands.

## Quick Verification Commands

```bash
npm run typecheck
npm run lint
npm run build
npm test
```
