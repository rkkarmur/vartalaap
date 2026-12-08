import fs from "node:fs";
import path from "node:path";
import "reflect-metadata";
import { DataSource } from "typeorm";
import { AppConfig } from "../../../../../config/env";
import { MessageMongoEntity } from "./mongo/entities/message.mongo-entity";
import { WebhookEventMongoEntity } from "./mongo/entities/webhook-event.mongo-entity";
import {
  createMessageEntitySchema,
} from "./sql/entities/message.orm-entity";
import {
  createWebhookEventEntitySchema,
} from "./sql/entities/webhook-event.orm-entity";
import { InitialMessagingSchema1710000000000 } from "./sql/migrations/1710000000000-InitialMessagingSchema";

/**
 * Builds a TypeORM DataSource configured for SQLite, PostgreSQL, or MongoDB.
 */
export function createTypeOrmDataSource(config: AppConfig): DataSource {
  if (config.DB_TYPE === "mongodb") {
    return new DataSource({
      type: "mongodb",
      url: config.MONGODB_URI,
      entities: [MessageMongoEntity, WebhookEventMongoEntity],
      synchronize: false,
      logging: false,
    });
  }

  if (config.DB_TYPE === "mysql") {
    return new DataSource({
      type: "mysql",
      ...(config.MYSQL_URL
        ? { url: config.MYSQL_URL }
        : {
            host: config.DB_HOST ?? "localhost",
            port: config.DB_PORT ?? 3306,
            username: config.DB_USER ?? "vartalaap",
            password: config.DB_PASSWORD ?? "vartalaap",
            database: config.DB_NAME ?? "vartalaap",
          }),
      timezone: "Z",
      charset: "utf8mb4",
      extra: {
        allowPublicKeyRetrieval: true,
      },
      entities: [
        createMessageEntitySchema("mysql"),
        createWebhookEventEntitySchema("mysql"),
      ],
      migrations: [InitialMessagingSchema1710000000000],
      synchronize: false,
      logging: false,
    });
  }

  if (config.DB_TYPE === "postgres") {
    return new DataSource({
      type: "postgres",
      ...(config.POSTGRES_URL
        ? { url: config.POSTGRES_URL }
        : {
            host: config.DB_HOST ?? "localhost",
            port: config.DB_PORT ?? 5432,
            username: config.DB_USER ?? "vartalaap",
            password: config.DB_PASSWORD ?? "vartalaap",
            database: config.DB_NAME ?? "vartalaap",
          }),
      entities: [
        createMessageEntitySchema("postgres"),
        createWebhookEventEntitySchema("postgres"),
      ],
      migrations: [InitialMessagingSchema1710000000000],
      synchronize: false,
      logging: false,
    });
  }

  if (config.SQLITE_PATH !== ":memory:") {
    fs.mkdirSync(path.dirname(path.resolve(config.SQLITE_PATH)), { recursive: true });
  }

  return new DataSource({
    type: "sqlite",
    database: config.SQLITE_PATH,
    entities: [
      createMessageEntitySchema("sqlite"),
      createWebhookEventEntitySchema("sqlite"),
    ],
    migrations: [InitialMessagingSchema1710000000000],
    synchronize: false,
    logging: false,
  });
}

export async function initializeDatabase(dataSource: DataSource, config: AppConfig): Promise<void> {
  if (!dataSource.isInitialized) {
    await dataSource.initialize();
  }

  if (config.DB_TYPE === "sqlite") {
    await dataSource.query("PRAGMA foreign_keys = ON;");
    await dataSource.query("PRAGMA busy_timeout = 5000;");
    if (config.SQLITE_PATH !== ":memory:") {
      await dataSource.query("PRAGMA journal_mode = WAL;");
    }
  }

  if (config.DB_TYPE === "mongodb") {
    await ensureMongoIndexes(dataSource);
    return;
  }

  if (config.DB_RUN_MIGRATIONS_ON_START) {
    await dataSource.runMigrations();
  }
}

async function ensureMongoIndexes(dataSource: DataSource): Promise<void> {
  const messageRepo = dataSource.getMongoRepository(MessageMongoEntity);
  const webhookRepo = dataSource.getMongoRepository(WebhookEventMongoEntity);

  await messageRepo.createCollectionIndex({ messageId: 1 }, { unique: true, name: "uq_messages_messageId" });
  await messageRepo.createCollectionIndex(
    { tenantId: 1, conversationId: 1, createdAt: 1, messageId: 1 },
    { name: "idx_messages_tenant_conv_created" }
  );
  await messageRepo.createCollectionIndex(
    { tenantId: 1, messageId: 1 },
    { name: "idx_messages_tenant_msg" }
  );

  await webhookRepo.createCollectionIndex(
    { eventId: 1 },
    { unique: true, name: "uq_webhook_events_eventId" }
  );
  await webhookRepo.createCollectionIndex(
    { messageId: 1 },
    { name: "idx_webhook_events_messageId" }
  );
}
