import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { ApplicationContainer, buildApplication } from "../../src/app";
import { loadConfig } from "../../src/config/env";

describe("Vartalaap Messaging API (Integration)", () => {
  const tempDirs: string[] = [];
  const containers: ApplicationContainer[] = [];

  async function createTestApp(overrides?: {
    sqlitePath?: string;
    webhookProcessingMode?: "inline" | "async";
  }) {
    let sqlitePath = overrides?.sqlitePath;
    if (!sqlitePath) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vartalaap-test-"));
      tempDirs.push(dir);
      sqlitePath = path.join(dir, "test.sqlite");
    }

    const config = loadConfig({
      NODE_ENV: "test",
      LOG_LEVEL: "silent",
      DB_TYPE: "sqlite",
      SQLITE_PATH: sqlitePath,
      DB_RUN_MIGRATIONS_ON_START: true,
      WEBHOOK_PROCESSING_MODE: overrides?.webhookProcessingMode ?? "inline",
      WEBHOOK_MAX_RETRIES: 2,
      WEBHOOK_RETRY_BASE_DELAY_MS: 5,
    });

    const container = await buildApplication(config);
    containers.push(container);
    return { container, sqlitePath };
  }

  afterEach(async () => {
    while (containers.length > 0) {
      const c = containers.pop();
      if (c) await c.close();
    }
    while (tempDirs.length > 0) {
      const d = tempDirs.pop();
      if (d && fs.existsSync(d)) {
        fs.rmSync(d, { recursive: true, force: true });
      }
    }
  });

  it("creates a message as QUEUED and persists it across a full server/database restart", async () => {
    const { container: firstRun, sqlitePath } = await createTestApp();

    const createRes = await request(firstRun.app)
      .post("/api/v1/messages")
      .send({
        tenantId: "tenant-a",
        conversationId: "conv-100",
        to: "+919876543210",
        text: "Your Order has shipped",
      })
      .expect(201);

    expect(createRes.body.data).toMatchObject({
      tenantId: "tenant-a",
      conversationId: "conv-100",
      to: "+919876543210",
      text: "Your Order has shipped",
      status: "QUEUED",
      version: 1,
    });
    const messageId = createRes.body.data.messageId as string;
    expect(messageId).toMatch(/^msg_/);

    // Simulate process restart against the exact same SQLite file
    await firstRun.close();
    containers.pop();

    const { container: secondRun } = await createTestApp({ sqlitePath });
    const fetchRes = await request(secondRun.app)
      .get(`/api/v1/messages/${messageId}`)
      .set("x-tenant-id", "tenant-a")
      .expect(200);

    expect(fetchRes.body.data.messageId).toBe(messageId);
    expect(fetchRes.body.data.status).toBe("QUEUED");
  });

  it("handles idempotent webhooks, forward progression, and out-of-order rejection", async () => {
    const { container } = await createTestApp();

    const createRes = await request(container.app)
      .post("/api/v1/messages")
      .send({
        tenantId: "tenant-a",
        conversationId: "conv-200",
        to: "+919876543210",
        text: "Order confirmed",
      })
      .expect(201);

    const messageId = createRes.body.data.messageId as string;

    // 1. Out-of-order DELIVERED arrives before SENT (QUEUED -> DELIVERED allowed)
    const deliveredRes = await request(container.app)
      .post("/api/v1/webhooks/provider")
      .send({
        eventId: "evt-001",
        messageId,
        status: "DELIVERED",
        occurredAt: "2026-10-16T08:30:00.000Z",
      })
      .expect(200);

    expect(deliveredRes.body.data).toMatchObject({
      eventId: "evt-001",
      duplicate: false,
      outcome: "APPLIED",
      currentMessageStatus: "DELIVERED",
    });

    // 2. Duplicate eventId replay must be idempotently ignored
    const duplicateRes = await request(container.app)
      .post("/api/v1/webhooks/provider")
      .send({
        eventId: "evt-001",
        messageId,
        status: "DELIVERED",
        occurredAt: "2026-10-16T08:30:00.000Z",
      })
      .expect(200);

    expect(duplicateRes.body.data).toMatchObject({
      eventId: "evt-001",
      duplicate: true,
      outcome: "DUPLICATE_IGNORED",
    });

    // 3. Delayed SENT event must NOT regress DELIVERED -> SENT
    const delayedSentRes = await request(container.app)
      .post("/api/v1/webhooks/provider")
      .send({
        eventId: "evt-002",
        messageId,
        status: "SENT",
        occurredAt: "2026-10-16T08:29:00.000Z",
      })
      .expect(200);

    expect(delayedSentRes.body.data).toMatchObject({
      eventId: "evt-002",
      duplicate: false,
      outcome: "IGNORED_OUT_OF_ORDER",
      currentMessageStatus: "DELIVERED",
    });

    // 4. Advance DELIVERED -> READ
    await request(container.app)
      .post("/api/v1/webhooks/provider")
      .send({
        eventId: "evt-003",
        messageId,
        status: "READ",
        occurredAt: "2026-10-16T08:31:00.000Z",
      })
      .expect(200);

    // 5. Delayed FAILED event after READ must be ignored
    const lateFailedRes = await request(container.app)
      .post("/api/v1/webhooks/provider")
      .send({
        eventId: "evt-004",
        messageId,
        status: "FAILED",
        occurredAt: "2026-10-16T08:32:00.000Z",
      })
      .expect(200);

    expect(lateFailedRes.body.data.outcome).toBe("IGNORED_OUT_OF_ORDER");

    const finalMsg = await request(container.app)
      .get(`/api/v1/messages/${messageId}`)
      .set("x-tenant-id", "tenant-a")
      .expect(200);

    expect(finalMsg.body.data.status).toBe("READ");
    expect(finalMsg.body.data.version).toBe(3); // QUEUED(1) -> DELIVERED(2) -> READ(3)
    expect(finalMsg.body.data.deliveredAt).toBe("2026-10-16T08:30:00.000Z");
    expect(finalMsg.body.data.readAt).toBe("2026-10-16T08:31:00.000Z");
    expect(finalMsg.body.data.failedAt).toBeNull();
  });

  it("enforces stable chronological cursor pagination and strict tenant isolation", async () => {
    const { container } = await createTestApp();

    const createdIds: string[] = [];
    for (let i = 1; i <= 5; i++) {
      const res = await request(container.app)
        .post("/api/v1/messages")
        .send({
          tenantId: "tenant-a",
          conversationId: "conv-shared",
          to: "+919876543210",
          text: `Msg ${i}`,
        })
        .expect(201);
      createdIds.push(res.body.data.messageId);
    }

    // Create message in same conversationId for tenant-b
    const tenantBRes = await request(container.app)
      .post("/api/v1/messages")
      .send({
        tenantId: "tenant-b",
        conversationId: "conv-shared",
        to: "+919876543211",
        text: "Secret tenant-b message",
      })
      .expect(201);

    // Page 1 (limit=2)
    const page1 = await request(container.app)
      .get("/api/v1/conversations/conv-shared/messages?limit=2")
      .set("x-tenant-id", "tenant-a")
      .expect(200);

    expect(page1.body.data).toHaveLength(2);
    expect(page1.body.pagination.hasMore).toBe(true);
    expect(page1.body.pagination.nextCursor).toBeTruthy();

    // Page 2
    const page2 = await request(container.app)
      .get(
        `/api/v1/conversations/conv-shared/messages?limit=2&cursor=${page1.body.pagination.nextCursor}`
      )
      .set("x-tenant-id", "tenant-a")
      .expect(200);

    expect(page2.body.data).toHaveLength(2);
    expect(page2.body.pagination.hasMore).toBe(true);

    // Page 3 (final 1 item)
    const page3 = await request(container.app)
      .get(
        `/api/v1/conversations/conv-shared/messages?limit=2&cursor=${page2.body.pagination.nextCursor}`
      )
      .set("x-tenant-id", "tenant-a")
      .expect(200);

    expect(page3.body.data).toHaveLength(1);
    expect(page3.body.pagination.hasMore).toBe(false);
    expect(page3.body.pagination.nextCursor).toBeNull();

    const collectedIds = [
      ...page1.body.data,
      ...page2.body.data,
      ...page3.body.data,
    ].map((m: { messageId: string }) => m.messageId);
    expect(collectedIds).toEqual(createdIds);

    // Cross-tenant read must return 404
    await request(container.app)
      .get(`/api/v1/messages/${tenantBRes.body.data.messageId}`)
      .set("x-tenant-id", "tenant-a")
      .expect(404);

    // Missing x-tenant-id must return 401
    await request(container.app)
      .get("/api/v1/conversations/conv-shared/messages")
      .expect(401);
  });

  it("returns clear 4xx errors for invalid payloads, malformed JSON, bad cursors, and unknown messageId", async () => {
    const { container } = await createTestApp();

    // Invalid message creation payload
    const badCreate = await request(container.app)
      .post("/api/v1/messages")
      .send({
        tenantId: "",
        conversationId: "conv-1",
        to: "invalid-phone",
        text: "",
      })
      .expect(400);
    expect(badCreate.body.error.code).toBe("VALIDATION_ERROR");

    // Malformed JSON
    const badJson = await request(container.app)
      .post("/api/v1/messages")
      .set("Content-Type", "application/json")
      .send("{bad json")
      .expect(400);
    expect(badJson.body.error.code).toBe("INVALID_JSON");

    // Invalid webhook payload (QUEUED is not a valid webhook status)
    const badWebhook = await request(container.app)
      .post("/api/v1/webhooks/provider")
      .send({
        eventId: "evt-bad",
        messageId: "msg-123",
        status: "QUEUED",
        occurredAt: "not-a-date",
      })
      .expect(400);
    expect(badWebhook.body.error.code).toBe("VALIDATION_ERROR");

    // Unknown messageId on webhook returns 404
    const unknownMsg = await request(container.app)
      .post("/api/v1/webhooks/provider")
      .send({
        eventId: "evt-unknown",
        messageId: "msg_does-not-exist",
        status: "SENT",
        occurredAt: "2026-10-16T08:30:00.000Z",
      })
      .expect(404);
    expect(unknownMsg.body.error.code).toBe("MESSAGE_NOT_FOUND");

    // Invalid pagination cursor returns 400
    await request(container.app)
      .get("/api/v1/conversations/conv-1/messages?cursor=not-valid-base64")
      .set("x-tenant-id", "tenant-a")
      .expect(400);
  });

  it("supports async webhook mode (202 Accepted) and drains background work cleanly", async () => {
    const { container } = await createTestApp({ webhookProcessingMode: "async" });

    const createRes = await request(container.app)
      .post("/api/v1/messages")
      .send({
        tenantId: "tenant-async",
        conversationId: "conv-async",
        to: "+919876543210",
        text: "Async webhook test",
      })
      .expect(201);

    const messageId = createRes.body.data.messageId as string;

    const webhookRes = await request(container.app)
      .post("/api/v1/webhooks/provider")
      .send({
        eventId: "evt-async-1",
        messageId,
        status: "SENT",
        occurredAt: "2026-10-16T08:30:00.000Z",
      })
      .expect(202);

    expect(webhookRes.body.data.outcome).toBe("QUEUED_FOR_PROCESSING");

    await container.queue.drain();

    const getRes = await request(container.app)
      .get(`/api/v1/messages/${messageId}`)
      .set("x-tenant-id", "tenant-async")
      .expect(200);

    expect(getRes.body.data.status).toBe("SENT");
  });

  it("exposes /health, /metrics, and /docs/json Swagger OpenAPI spec", async () => {
    const { container } = await createTestApp();

    const healthRes = await request(container.app).get("/health").expect(200);
    expect(healthRes.body.status).toBe("ok");
    expect(healthRes.body.database).toMatchObject({
      status: "up",
      driver: "sqlite",
    });

    const metricsRes = await request(container.app).get("/metrics").expect(200);
    expect(metricsRes.body.data.httpRequestsTotal).toBeGreaterThanOrEqual(1);

    const swaggerRes = await request(container.app).get("/docs/json").expect(200);
    expect(swaggerRes.body.openapi).toBe("3.0.3");
    expect(swaggerRes.body.paths["/api/v1/messages"]).toBeDefined();
    expect(swaggerRes.body.paths["/api/v1/webhooks/provider"]).toBeDefined();
  });
});
