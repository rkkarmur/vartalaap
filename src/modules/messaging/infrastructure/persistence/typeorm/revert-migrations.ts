import { loadConfig } from "../../../../../config/env";
import { createTypeOrmDataSource } from "./data-source";

async function main(): Promise<void> {
  const config = loadConfig();
  if (config.DB_TYPE === "mongodb") {
    console.log("MongoDB does not use SQL migrations.");
    return;
  }

  const ds = createTypeOrmDataSource(config);
  await ds.initialize();
  try {
    await ds.undoLastMigration();
    console.log("Reverted last migration successfully.");
  } finally {
    await ds.destroy();
  }
}

main().catch((err) => {
  console.error("Migration revert failed:", err);
  process.exit(1);
});
