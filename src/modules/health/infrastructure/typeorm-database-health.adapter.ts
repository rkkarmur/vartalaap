import { DataSource } from "typeorm";
import { MessageMongoEntity } from "../../messaging/infrastructure/persistence/typeorm/mongo/entities/message.mongo-entity";
import { DatabaseDriver, DatabaseHealthPort, DatabaseHealthResult } from "../ports/database-health.port";

export class TypeOrmDatabaseHealthAdapter implements DatabaseHealthPort {
  constructor(
    private readonly dataSource: DataSource,
    private readonly driver: DatabaseDriver
  ) {}

  async checkHealth(): Promise<DatabaseHealthResult> {
    const startedAt = Date.now();
    try {
      if (!this.dataSource.isInitialized) {
        return { status: "down", driver: this.driver, latencyMs: Date.now() - startedAt };
      }

      if (this.driver === "mongodb") {
        // Execute lightweight count/command without exposing credentials
        await this.dataSource.getMongoRepository(MessageMongoEntity).count();
      } else {
        await this.dataSource.query("SELECT 1");
      }

      return {
        status: "up",
        driver: this.driver,
        latencyMs: Date.now() - startedAt,
      };
    } catch {
      return {
        status: "down",
        driver: this.driver,
        latencyMs: Date.now() - startedAt,
      };
    }
  }
}
