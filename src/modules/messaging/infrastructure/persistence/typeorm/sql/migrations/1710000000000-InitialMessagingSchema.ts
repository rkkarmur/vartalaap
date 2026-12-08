import { MigrationInterface, QueryRunner, Table, TableIndex } from "typeorm";

export class InitialMessagingSchema1710000000000 implements MigrationInterface {
  name = "InitialMessagingSchema1710000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const dbType = queryRunner.connection.options.type;
    const isPostgres = dbType === "postgres";
    const isMysql = dbType === "mysql";
    const tsType = isPostgres ? "timestamptz" : "datetime";
    const tsPrecision = isMysql ? 3 : undefined;

    await queryRunner.createTable(
      new Table({
        name: "messages",
        columns: [
          { name: "message_id", type: "varchar", length: "128", isPrimary: true },
          { name: "tenant_id", type: "varchar", length: "64", isNullable: false },
          { name: "conversation_id", type: "varchar", length: "128", isNullable: false },
          { name: "recipient_to", type: "varchar", length: "32", isNullable: false },
          { name: "text", type: "text", isNullable: false },
          { name: "status", type: "varchar", length: "24", isNullable: false },
          { name: "version", type: "integer", isNullable: false, default: 1 },
          { name: "last_event_id", type: "varchar", length: "128", isNullable: true },
          { name: "status_occurred_at", type: tsType, precision: tsPrecision, isNullable: true },
          { name: "sent_at", type: tsType, precision: tsPrecision, isNullable: true },
          { name: "delivered_at", type: tsType, precision: tsPrecision, isNullable: true },
          { name: "read_at", type: tsType, precision: tsPrecision, isNullable: true },
          { name: "failed_at", type: tsType, precision: tsPrecision, isNullable: true },
          { name: "created_at", type: tsType, precision: tsPrecision, isNullable: false },
          { name: "updated_at", type: tsType, precision: tsPrecision, isNullable: false },
        ],
      }),
      true
    );

    await queryRunner.createIndex(
      "messages",
      new TableIndex({
        name: "idx_messages_tenant_conv_created",
        columnNames: ["tenant_id", "conversation_id", "created_at", "message_id"],
      })
    );

    await queryRunner.createIndex(
      "messages",
      new TableIndex({
        name: "idx_messages_tenant_msg",
        columnNames: ["tenant_id", "message_id"],
      })
    );

    await queryRunner.createTable(
      new Table({
        name: "webhook_events",
        columns: [
          { name: "event_id", type: "varchar", length: "128", isPrimary: true },
          { name: "message_id", type: "varchar", length: "128", isNullable: false },
          { name: "target_status", type: "varchar", length: "24", isNullable: false },
          { name: "occurred_at", type: tsType, precision: tsPrecision, isNullable: false },
          { name: "processing_status", type: "varchar", length: "32", isNullable: false },
          { name: "attempts", type: "integer", isNullable: false, default: 0 },
          { name: "last_error", type: "text", isNullable: true },
          { name: "received_at", type: tsType, precision: tsPrecision, isNullable: false },
          { name: "processed_at", type: tsType, precision: tsPrecision, isNullable: true },
        ],
        foreignKeys: [
          {
            name: "fk_webhook_events_message_id",
            columnNames: ["message_id"],
            referencedTableName: "messages",
            referencedColumnNames: ["message_id"],
            onDelete: "CASCADE",
          },
        ],
      }),
      true
    );

    await queryRunner.createIndex(
      "webhook_events",
      new TableIndex({
        name: "idx_webhook_events_message_id",
        columnNames: ["message_id"],
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropIndex("webhook_events", "idx_webhook_events_message_id");
    await queryRunner.dropTable("webhook_events", true);
    await queryRunner.dropIndex("messages", "idx_messages_tenant_msg");
    await queryRunner.dropIndex("messages", "idx_messages_tenant_conv_created");
    await queryRunner.dropTable("messages", true);
  }
}
