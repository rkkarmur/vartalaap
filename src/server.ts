import "reflect-metadata";
import { buildApplication } from "./app";
import { loadConfig } from "./config/env";

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const container = await buildApplication(config);

  const server = container.app.listen(config.PORT, () => {
    container.logger.info("server_started", {
      port: config.PORT,
      dbType: config.DB_TYPE,
      webhookProcessingMode: config.WEBHOOK_PROCESSING_MODE,
      docsUrl: `http://localhost:${config.PORT}/docs`,
    });
  });

  const shutdown = async (signal: string) => {
    container.logger.info("shutdown_initiated", { signal });
    server.close(async () => {
      try {
        await container.close();
        container.logger.info("shutdown_completed");
        process.exit(0);
      } catch (err) {
        container.logger.error("shutdown_failed", {
          error: err instanceof Error ? err.message : String(err),
        });
        process.exit(1);
      }
    });
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

bootstrap().catch((err) => {
  console.error("Fatal error during server startup:", err);
  process.exit(1);
});
