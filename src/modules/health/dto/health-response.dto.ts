import { DatabaseDriver } from "../ports/database-health.port";

export interface HealthResponseDto {
  status: "ok" | "degraded";
  timestamp: string;
  uptimeSeconds: number;
  database: {
    status: "up" | "down";
    driver: DatabaseDriver;
    latencyMs: number;
  };
}
