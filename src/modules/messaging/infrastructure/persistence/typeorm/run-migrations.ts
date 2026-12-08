import { loadConfig } from "../../../../../config/env";
import { createTypeOrmDataSource } from "./data-source";

async function main(): Promise<void> {
  const config = loadConfig();
  if (config.DB_TYPE === "mongodb") {
    console.log("MongoDB uses collection indexes ensured automatically at startup; no SQL migrations to run.");
    return;
  }

  const ds = createTypeOrmDataSource(config);
  await ds.initialize();
  try {
    const executed = await ds.runMigrations();
    console.log(`Executed ${executed.length} migration(s):`, executed.map((m) => m.name));
  } finally {
    await ds.destroy();
  }
}

main().catch((err) => {
  console.error("Migration run failed:", err);
  process.exit(1);
});
