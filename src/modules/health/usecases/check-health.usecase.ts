import { ClockPort } from "../../../shared/ports/clock.port";
import { HealthResponseDto } from "../dto/health-response.dto";
import { DatabaseHealthPort } from "../ports/database-health.port";

export class CheckHealthUseCase {
  constructor(
    private readonly databaseHealth: DatabaseHealthPort,
    private readonly clock: ClockPort,
    private readonly startedAt: Date
  ) {}

  async execute(): Promise<{ httpStatus: number; body: HealthResponseDto }> {
    const db = await this.databaseHealth.checkHealth();
    const now = this.clock.now();
    const healthy = db.status === "up";

    return {
      httpStatus: healthy ? 200 : 503,
      body: {
        status: healthy ? "ok" : "degraded",
        timestamp: now.toISOString(),
        uptimeSeconds: Math.max(0, Math.floor((now.getTime() - this.startedAt.getTime()) / 1000)),
        database: db,
      },
    };
  }
}
