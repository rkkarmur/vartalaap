# Docker & Docker Compose Guide

This guide explains how to build, run, verify, and troubleshoot the Vartalaap Messaging API using **Docker** and **Docker Compose** across **PostgreSQL** (SQL), **MySQL** (SQL), **SQLite** (SQL), and **MongoDB** (NoSQL) backends.

---

## 1. Prerequisites

- Docker Engine 24+ (`docker --version`)
- Docker Compose v2+ (`docker compose version`)

---

## 2. Quick Start with PostgreSQL (Default Compose Stack)

The default `docker-compose.yml` brings up **PostgreSQL 16** (`postgres`) and the **Node.js API** (`api`), runs database migrations automatically on startup, and exposes the API + Swagger UI on port `3000`.

```bash
# Build and start PostgreSQL + API in the background
docker compose up --build -d

# Check container health
docker compose ps

# Follow API structured logs
docker compose logs -f api
```

Once healthy:
- Health check: `http://localhost:3000/health`
- Swagger UI: `http://localhost:3000/docs`
- Metrics: `http://localhost:3000/metrics`

To verify persistence across container restarts:
```bash
# Restart the API container without deleting database volumes
docker compose restart api
```

---

## 3. Running with MongoDB (NoSQL) and/or MySQL (SQL) Profiles

The Compose file defines dedicated profiles so you can run PostgreSQL, MongoDB, and MySQL independently or simultaneously:

### MongoDB Profile (`api-mongo` on port `3001`)
```bash
docker compose --profile mongo up --build -d mongodb api-mongo
curl http://localhost:3001/health
```

### MySQL 8.4 Profile (`api-mysql` on port `3002`, MySQL host port `3307`)
```bash
docker compose --profile mysql up --build -d mysql api-mysql
curl http://localhost:3002/health
```

### Both MySQL and MongoDB Together (for cross-backend E2E verification)
```bash
docker compose --profile mysql --profile mongo up --build -d mysql api-mysql mongodb api-mongo
RUN_DOCKER_E2E=true npm run test:docker
```

---

## 4. Running Standalone Container with SQLite

You can also run only the API image backed by a mounted SQLite volume (no external database service needed):

```bash
# Build the image
docker build -t vartalaap-api:latest .

# Run with persistent SQLite volume
docker run -d \
  --name vartalaap-sqlite \
  -p 3000:3000 \
  -e DB_TYPE=sqlite \
  -e SQLITE_PATH=/app/data/vartalaap.sqlite \
  -e DB_RUN_MIGRATIONS_ON_START=true \
  -v vartalaap_sqlite_data:/app/data \
  vartalaap-api:latest
```

---

## 5. Running Database Migrations Manually in Docker

By default `DB_RUN_MIGRATIONS_ON_START=true` executes pending TypeORM migrations automatically. To run or inspect migrations manually in a container:

```bash
# Run migrations against the compose postgres instance
docker compose run --rm api node -e "console.log('Use npm run migration:run locally or set DB_RUN_MIGRATIONS_ON_START=true')"
```

If you want to run the TypeScript migration CLI inside a dev/builder container:
```bash
docker compose exec postgres psql -U vartalaap -d vartalaap -c "\dt"
```

---

## 6. Environment Overrides

You can override defaults in a `.env` file or inline before `docker compose`:

| Variable | Default in Compose | Description |
| --- | --- | --- |
| `PORT` | `3000` | Host port mapped to `api` (PostgreSQL) |
| `MONGO_API_PORT` | `3001` | Host port mapped to `api-mongo` |
| `MYSQL_API_PORT` | `3002` | Host port mapped to `api-mysql` |
| `MYSQL_PORT` | `3307` | Host port mapped to MySQL container |
| `DB_TYPE` | `postgres` | `postgres`, `mysql`, `sqlite`, or `mongodb` |
| `DB_USER` | `vartalaap` | PostgreSQL username |
| `DB_PASSWORD` | `vartalaap` | PostgreSQL password |
| `DB_NAME` | `vartalaap` | PostgreSQL database name |
| `WEBHOOK_PROCESSING_MODE` | `inline` | `inline` (HTTP 200) or `async` (HTTP 202 background worker) |
| `WEBHOOK_MAX_RETRIES` | `3` | Retry attempts on transient/optimistic lock failures |
| `WEBHOOK_RETRY_BASE_DELAY_MS` | `50` | Exponential backoff base delay in ms |

---

## 7. Stopping and Cleaning Up

```bash
# Stop containers while preserving DB volumes (data persists)
docker compose down

# Stop containers AND delete database volumes (fresh reset)
docker compose --profile mongo down -v
```
