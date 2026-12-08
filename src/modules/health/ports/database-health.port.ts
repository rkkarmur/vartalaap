export type DatabaseDriver = "sqlite" | "postgres" | "mysql" | "mongodb";

export interface DatabaseHealthResult {
  status: "up" | "down";
  driver: DatabaseDriver;
  latencyMs: number;
}

export interface DatabaseHealthPort {
  checkHealth(): Promise<DatabaseHealthResult>;
}
