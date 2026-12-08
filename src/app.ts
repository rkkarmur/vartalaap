import "reflect-metadata";
import express, { Express } from "express";
import swaggerUi from "swagger-ui-express";
import { DataSource } from "typeorm";
import { AppConfig } from "./config/env";
import { HealthController } from "./modules/health/controllers/health.controller";
import { TypeOrmDatabaseHealthAdapter } from "./modules/health/infrastructure/typeorm-database-health.adapter";
import { createHealthRoutes } from "./modules/health/routes/health.routes";
import { CheckHealthUseCase } from "./modules/health/usecases/check-health.usecase";
import { MessageController } from "./modules/messaging/controllers/message.controller";
import { WebhookController } from "./modules/messaging/controllers/webhook.controller";
import {
  createTypeOrmDataSource,
  initializeDatabase,
} from "./modules/messaging/infrastructure/persistence/typeorm/data-source";
import { TypeOrmMongoMessageRepository } from "./modules/messaging/infrastructure/persistence/typeorm/mongo/typeorm-mongo-message.repository";
import { TypeOrmMongoUnitOfWork } from "./modules/messaging/infrastructure/persistence/typeorm/mongo/typeorm-mongo-unit-of-work";
import { TypeOrmMongoWebhookEventRepository } from "./modules/messaging/infrastructure/persistence/typeorm/mongo/typeorm-mongo-webhook-event.repository";
import { TypeOrmSqlMessageRepository } from "./modules/messaging/infrastructure/persistence/typeorm/sql/typeorm-sql-message.repository";
import { TypeOrmSqlUnitOfWork } from "./modules/messaging/infrastructure/persistence/typeorm/sql/typeorm-sql-unit-of-work";
import { TypeOrmSqlWebhookEventRepository } from "./modules/messaging/infrastructure/persistence/typeorm/sql/typeorm-sql-webhook-event.repository";
import { InProcessWebhookQueueAdapter } from "./modules/messaging/infrastructure/queue/in-process-webhook-queue.adapter";
import { MessageRepositoryPort } from "./modules/messaging/ports/message.repository.port";
import { UnitOfWorkPort } from "./modules/messaging/ports/unit-of-work.port";
import { WebhookEventRepositoryPort } from "./modules/messaging/ports/webhook-event.repository.port";
import { WebhookQueuePort } from "./modules/messaging/ports/webhook-queue.port";
import { createConversationRoutes } from "./modules/messaging/routes/conversation.routes";
import { createMessageRoutes } from "./modules/messaging/routes/message.routes";
import { createWebhookRoutes } from "./modules/messaging/routes/webhook.routes";
import { CreateMessageUseCase } from "./modules/messaging/usecases/create-message.usecase";
import { GetMessageByIdUseCase } from "./modules/messaging/usecases/get-message-by-id.usecase";
import { IngestProviderWebhookUseCase } from "./modules/messaging/usecases/ingest-provider-webhook.usecase";
import { ListConversationMessagesUseCase } from "./modules/messaging/usecases/list-conversation-messages.usecase";
import { ProcessWebhookEventUseCase } from "./modules/messaging/usecases/process-webhook-event.usecase";
import { NotFoundError } from "./shared/domain/app-error";
import { SystemClockAdapter } from "./shared/infrastructure/clock/system-clock.adapter";
import { createCorrelationIdMiddleware } from "./shared/infrastructure/http/middlewares/correlation-id.middleware";
import { createErrorHandlerMiddleware } from "./shared/infrastructure/http/middlewares/error-handler.middleware";
import { createRequestLoggerMiddleware } from "./shared/infrastructure/http/middlewares/request-logger.middleware";
import { sendRawJson } from "./shared/infrastructure/http/response/http-response";
import { openApiDocument } from "./shared/infrastructure/http/swagger/openapi";
import { CryptoIdGeneratorAdapter } from "./shared/infrastructure/id/crypto-id-generator.adapter";
import { PinoLoggerAdapter } from "./shared/infrastructure/logger/pino-logger.adapter";
import { InMemoryMetricsAdapter } from "./shared/infrastructure/metrics/in-memory-metrics.adapter";
import { LoggerPort } from "./shared/ports/logger.port";
import { MetricsPort } from "./shared/ports/metrics.port";

export interface ApplicationContainer {
  app: Express;
  dataSource: DataSource;
  queue: WebhookQueuePort;
  logger: LoggerPort;
  metrics: MetricsPort;
  close: () => Promise<void>;
}

/**
 * Composes all adapters, use cases, controllers, Swagger docs, and Express middlewares.
 */
export async function buildApplication(config: AppConfig): Promise<ApplicationContainer> {
  const logger = new PinoLoggerAdapter(config.LOG_LEVEL, config.NODE_ENV === "test");
  const metrics = new InMemoryMetricsAdapter();
  const idGenerator = new CryptoIdGeneratorAdapter();
  const clock = new SystemClockAdapter();
  const startedAt = clock.now();

  const dataSource = createTypeOrmDataSource(config);
  await initializeDatabase(dataSource, config);

  let messageRepo: MessageRepositoryPort;
  let webhookEventRepo: WebhookEventRepositoryPort;
  let unitOfWork: UnitOfWorkPort;

  if (config.DB_TYPE === "mongodb") {
    messageRepo = new TypeOrmMongoMessageRepository(dataSource);
    webhookEventRepo = new TypeOrmMongoWebhookEventRepository(dataSource);
    unitOfWork = new TypeOrmMongoUnitOfWork();
  } else {
    messageRepo = new TypeOrmSqlMessageRepository(dataSource);
    webhookEventRepo = new TypeOrmSqlWebhookEventRepository(dataSource);
    unitOfWork = new TypeOrmSqlUnitOfWork(dataSource);
  }

  const processWebhookEventUseCase = new ProcessWebhookEventUseCase(
    unitOfWork,
    messageRepo,
    webhookEventRepo,
    clock,
    logger,
    metrics
  );

  const queue = new InProcessWebhookQueueAdapter(processWebhookEventUseCase, logger, metrics, {
    maxRetries: config.WEBHOOK_MAX_RETRIES,
    baseDelayMs: config.WEBHOOK_RETRY_BASE_DELAY_MS,
  });

  const createMessageUseCase = new CreateMessageUseCase(
    messageRepo,
    idGenerator,
    clock,
    logger,
    metrics
  );
  const getMessageByIdUseCase = new GetMessageByIdUseCase(messageRepo);
  const listConversationMessagesUseCase = new ListConversationMessagesUseCase(messageRepo);
  const ingestProviderWebhookUseCase = new IngestProviderWebhookUseCase(
    messageRepo,
    webhookEventRepo,
    queue,
    clock,
    logger,
    metrics,
    config.WEBHOOK_PROCESSING_MODE
  );

  const dbHealthAdapter = new TypeOrmDatabaseHealthAdapter(dataSource, config.DB_TYPE);
  const checkHealthUseCase = new CheckHealthUseCase(dbHealthAdapter, clock, startedAt);

  const messageController = new MessageController(
    createMessageUseCase,
    getMessageByIdUseCase,
    listConversationMessagesUseCase
  );
  const webhookController = new WebhookController(ingestProviderWebhookUseCase);
  const healthController = new HealthController(checkHealthUseCase, metrics);

  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "256kb" }));
  app.use(createCorrelationIdMiddleware(idGenerator));
  app.use(createRequestLoggerMiddleware(logger, metrics));

  // Swagger / OpenAPI docs
  app.get("/docs/json", (_req, res) => {
    sendRawJson(res, 200, openApiDocument);
  });
  app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));

  // System routes
  app.use(createHealthRoutes(healthController));

  // API v1 routes
  app.use("/api/v1", createMessageRoutes(messageController));
  app.use("/api/v1", createConversationRoutes(messageController));
  app.use("/api/v1", createWebhookRoutes(webhookController));

  // Fallback 404
  app.use((req, _res, next) => {
    next(new NotFoundError("ROUTE_NOT_FOUND", `Route ${req.method} ${req.path} not found`));
  });

  app.use(createErrorHandlerMiddleware(logger));

  return {
    app,
    dataSource,
    queue,
    logger,
    metrics,
    close: async () => {
      await queue.drain();
      if (dataSource.isInitialized) {
        await dataSource.destroy();
      }
    },
  };
}
