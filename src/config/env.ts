import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ quiet: true } as dotenv.DotenvConfigOptions);

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),

  DB_TYPE: z.enum(["sqlite", "postgres", "mysql", "mongodb"]).default("sqlite"),
  SQLITE_PATH: z.string().min(1).default("./data/vartalaap.sqlite"),
  POSTGRES_URL: z.string().optional(),
  MYSQL_URL: z.string().optional(),
  DB_HOST: z.string().optional(),
  DB_PORT: z.coerce.number().int().optional(),
  DB_USER: z.string().optional(),
  DB_PASSWORD: z.string().optional(),
  DB_NAME: z.string().optional(),
  MONGODB_URI: z.string().default("mongodb://localhost:27017/vartalaap"),

  DB_RUN_MIGRATIONS_ON_START: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),

  WEBHOOK_PROCESSING_MODE: z.enum(["inline", "async"]).default("inline"),
  WEBHOOK_MAX_RETRIES: z.coerce.number().int().min(0).max(10).default(3),
  WEBHOOK_RETRY_BASE_DELAY_MS: z.coerce.number().int().min(1).max(10000).default(50),
});

export type AppConfig = z.infer<typeof envSchema>;

/**
 * Parses and validates environment variables once at startup.
 */
export function loadConfig(overrides?: Partial<Record<keyof AppConfig, string | number | boolean>>): AppConfig {
  const merged = {
    ...process.env,
    ...(overrides
      ? Object.fromEntries(
          Object.entries(overrides).map(([k, v]) => [k, v === undefined ? undefined : String(v)])
        )
      : {}),
  };

  const parsed = envSchema.safeParse(merged);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return parsed.data;
}
