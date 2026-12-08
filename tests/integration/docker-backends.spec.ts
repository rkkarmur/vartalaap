import { describe, expect, it } from "vitest";

const runLive = process.env.RUN_DOCKER_E2E === "true";

interface TargetBackend {
  name: string;
  expectedDriver: "mysql" | "mongodb";
  baseUrl: string;
}

const BACKENDS: TargetBackend[] = [
  {
    name: "Docker MySQL",
    expectedDriver: "mysql",
    baseUrl: process.env.MYSQL_API_URL ?? "http://127.0.0.1:3002",
  },
  {
    name: "Docker MongoDB",
    expectedDriver: "mongodb",
    baseUrl: process.env.MONGO_API_URL ?? "http://127.0.0.1:3001",
  },
];

async function apiJson(
  url: string,
  init?: RequestInit
): Promise<{ status: number; headers: Headers; body: Record<string, any> }> {
  const res = await fetch(url, init);
  const text = await res.text();
  const body = text ? (JSON.parse(text) as Record<string, any>) : {};
  return { status: res.status, headers: res.headers, body };
}

describe.skipIf(!runLive)("Live Docker Backend E2E Verification (MySQL & MongoDB)", () => {
  for (const backend of BACKENDS) {
    describe(`${backend.name} (${backend.baseUrl})`, () => {
      const runTag = `${backend.expectedDriver}-${Date.now()}`;
      const tenantA = `tenant-a-${runTag}`;
      const tenantB = `tenant-b-${runTag}`;

      it("GET /health, /docs/json, and /docs respond cleanly", async () => {
        const health = await apiJson(`${backend.baseUrl}/health`);
        expect(health.status).toBe(200);
        expect(health.body.status).toBe("ok");
        expect(health.body.database.status).toBe("up");
        expect(health.body.database.driver).toBe(backend.expectedDriver);

        const spec = await apiJson(`${backend.baseUrl}/docs/json`);
        expect(spec.status).toBe(200);
        expect(spec.body.openapi).toBe("3.0.3");

        const uiRes = await fetch(`${backend.baseUrl}/docs/`);
        expect(uiRes.status).toBe(200);
        const html = await uiRes.text();
        expect(html).toContain("Swagger UI");
      });

      it("handles POST /api/v1/messages validation, creation, and GET /api/v1/messages/:id tenant isolation", async () => {
        // 400 validation error
        const invalid = await apiJson(`${backend.baseUrl}/api/v1/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tenantId: tenantA,
            conversationId: "conv-1",
            to: "not-a-phone",
            text: "",
          }),
        });
        expect(invalid.status).toBe(400);
        expect(invalid.body.error.code).toBe("VALIDATION_ERROR");

        // 400 malformed JSON
        const badJson = await apiJson(`${backend.baseUrl}/api/v1/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{bad",
        });
        expect(badJson.status).toBe(400);
        expect(badJson.body.error.code).toBe("INVALID_JSON");

        // 403 tenant header mismatch
        const mismatch = await apiJson(`${backend.baseUrl}/api/v1/messages`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-tenant-id": tenantB,
          },
          body: JSON.stringify({
            tenantId: tenantA,
            conversationId: "conv-1",
            to: "+919876543210",
            text: "Hello",
          }),
        });
        expect(mismatch.status).toBe(403);

        // 201 create message
        const created = await apiJson(`${backend.baseUrl}/api/v1/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tenantId: tenantA,
            conversationId: `conv-main-${runTag}`,
            to: "+919876543210",
            text: "Your Order has shipped",
          }),
        });
        expect(created.status).toBe(201);
        expect(created.body.data.status).toBe("QUEUED");
        expect(created.body.data.version).toBe(1);
        const msgId = created.body.data.messageId as string;

        // 401 missing x-tenant-id
        const noTenant = await apiJson(`${backend.baseUrl}/api/v1/messages/${msgId}`);
        expect(noTenant.status).toBe(401);

        // 404 cross-tenant read
        const otherTenant = await apiJson(`${backend.baseUrl}/api/v1/messages/${msgId}`, {
          headers: { "x-tenant-id": tenantB },
        });
        expect(otherTenant.status).toBe(404);

        // 200 valid tenant read
        const fetched = await apiJson(`${backend.baseUrl}/api/v1/messages/${msgId}`, {
          headers: { "x-tenant-id": tenantA },
        });
        expect(fetched.status).toBe(200);
        expect(fetched.body.data.messageId).toBe(msgId);
        expect(fetched.body.data.text).toBe("Your Order has shipped");
      });

      it("handles idempotent webhooks, out-of-order rules, terminal FAILED state, and 404/400 errors", async () => {
        // 400 invalid webhook payload
        const badWebhook = await apiJson(`${backend.baseUrl}/api/v1/webhooks/provider`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventId: `evt-bad-${runTag}`,
            messageId: "msg-none",
            status: "QUEUED",
            occurredAt: "bad-date",
          }),
        });
        expect(badWebhook.status).toBe(400);

        // 404 unknown messageId
        const unknownMsg = await apiJson(`${backend.baseUrl}/api/v1/webhooks/provider`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventId: `evt-unk-${runTag}`,
            messageId: `msg_unknown_${runTag}`,
            status: "SENT",
            occurredAt: "2026-10-16T08:30:00.000Z",
          }),
        });
        expect(unknownMsg.status).toBe(404);
        expect(unknownMsg.body.error.code).toBe("MESSAGE_NOT_FOUND");

        // Create message 1: QUEUED -> DELIVERED -> (dup DELIVERED) -> (late SENT ignored) -> READ -> (late FAILED ignored)
        const m1 = await apiJson(`${backend.baseUrl}/api/v1/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tenantId: tenantA,
            conversationId: `conv-wh-${runTag}`,
            to: "+919876543210",
            text: "Webhook progression test",
          }),
        });
        const msg1Id = m1.body.data.messageId as string;

        const w1 = await apiJson(`${backend.baseUrl}/api/v1/webhooks/provider`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventId: `evt-1-${runTag}`,
            messageId: msg1Id,
            status: "DELIVERED",
            occurredAt: "2026-10-16T08:30:00.000Z",
          }),
        });
        expect(w1.status).toBe(200);
        expect(w1.body.data).toMatchObject({
          duplicate: false,
          outcome: "APPLIED",
          currentMessageStatus: "DELIVERED",
        });

        // Duplicate replay
        const w1Dup = await apiJson(`${backend.baseUrl}/api/v1/webhooks/provider`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventId: `evt-1-${runTag}`,
            messageId: msg1Id,
            status: "DELIVERED",
            occurredAt: "2026-10-16T08:30:00.000Z",
          }),
        });
        expect(w1Dup.status).toBe(200);
        expect(w1Dup.body.data).toMatchObject({
          duplicate: true,
          outcome: "DUPLICATE_IGNORED",
        });

        // Late SENT (out-of-order)
        const w2 = await apiJson(`${backend.baseUrl}/api/v1/webhooks/provider`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventId: `evt-2-${runTag}`,
            messageId: msg1Id,
            status: "SENT",
            occurredAt: "2026-10-16T08:29:00.000Z",
          }),
        });
        expect(w2.status).toBe(200);
        expect(w2.body.data).toMatchObject({
          duplicate: false,
          outcome: "IGNORED_OUT_OF_ORDER",
          currentMessageStatus: "DELIVERED",
        });

        // Advance to READ
        const w3 = await apiJson(`${backend.baseUrl}/api/v1/webhooks/provider`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventId: `evt-3-${runTag}`,
            messageId: msg1Id,
            status: "READ",
            occurredAt: "2026-10-16T08:31:00.000Z",
          }),
        });
        expect(w3.status).toBe(200);
        expect(w3.body.data).toMatchObject({
          outcome: "APPLIED",
          currentMessageStatus: "READ",
        });

        // Late FAILED after READ
        const w4 = await apiJson(`${backend.baseUrl}/api/v1/webhooks/provider`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventId: `evt-4-${runTag}`,
            messageId: msg1Id,
            status: "FAILED",
            occurredAt: "2026-10-16T08:32:00.000Z",
          }),
        });
        expect(w4.status).toBe(200);
        expect(w4.body.data.outcome).toBe("IGNORED_OUT_OF_ORDER");

        const final1 = await apiJson(`${backend.baseUrl}/api/v1/messages/${msg1Id}`, {
          headers: { "x-tenant-id": tenantA },
        });
        expect(final1.status).toBe(200);
        expect(final1.body.data.status).toBe("READ");
        expect(final1.body.data.version).toBe(3);

        // Create message 2: QUEUED -> SENT -> FAILED -> (DELIVERED ignored)
        const m2 = await apiJson(`${backend.baseUrl}/api/v1/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tenantId: tenantA,
            conversationId: `conv-wh-${runTag}`,
            to: "+919876543210",
            text: "Failure progression test",
          }),
        });
        const msg2Id = m2.body.data.messageId as string;

        await apiJson(`${backend.baseUrl}/api/v1/webhooks/provider`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventId: `evt-f1-${runTag}`,
            messageId: msg2Id,
            status: "SENT",
            occurredAt: "2026-10-16T08:30:00.000Z",
          }),
        });

        const failRes = await apiJson(`${backend.baseUrl}/api/v1/webhooks/provider`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventId: `evt-f2-${runTag}`,
            messageId: msg2Id,
            status: "FAILED",
            occurredAt: "2026-10-16T08:31:00.000Z",
          }),
        });
        expect(failRes.status).toBe(200);
        expect(failRes.body.data).toMatchObject({
          outcome: "APPLIED",
          currentMessageStatus: "FAILED",
        });

        const afterFail = await apiJson(`${backend.baseUrl}/api/v1/webhooks/provider`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventId: `evt-f3-${runTag}`,
            messageId: msg2Id,
            status: "DELIVERED",
            occurredAt: "2026-10-16T08:32:00.000Z",
          }),
        });
        expect(afterFail.status).toBe(200);
        expect(afterFail.body.data.outcome).toBe("IGNORED_OUT_OF_ORDER");
      });

      it("paginates conversation history chronologically with cursor and enforces tenant isolation", async () => {
        const convId = `conv-page-${runTag}`;
        const createdIds: string[] = [];

        for (let i = 1; i <= 5; i++) {
          const res = await apiJson(`${backend.baseUrl}/api/v1/messages`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              tenantId: tenantA,
              conversationId: convId,
              to: "+919876543210",
              text: `Page item ${i}`,
            }),
          });
          expect(res.status).toBe(201);
          createdIds.push(res.body.data.messageId as string);
        }

        // Tenant B message in the same conversationId
        const other = await apiJson(`${backend.baseUrl}/api/v1/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tenantId: tenantB,
            conversationId: convId,
            to: "+919876543299",
            text: "Tenant B secret",
          }),
        });
        expect(other.status).toBe(201);

        // Invalid cursor -> 400
        const badCursor = await apiJson(
          `${backend.baseUrl}/api/v1/conversations/${convId}/messages?cursor=bad_cursor`,
          { headers: { "x-tenant-id": tenantA } }
        );
        expect(badCursor.status).toBe(400);

        // Invalid limit -> 400
        const badLimit = await apiJson(
          `${backend.baseUrl}/api/v1/conversations/${convId}/messages?limit=500`,
          { headers: { "x-tenant-id": tenantA } }
        );
        expect(badLimit.status).toBe(400);

        const p1 = await apiJson(
          `${backend.baseUrl}/api/v1/conversations/${convId}/messages?limit=2`,
          { headers: { "x-tenant-id": tenantA } }
        );
        expect(p1.status).toBe(200);
        expect(p1.body.data).toHaveLength(2);
        expect(p1.body.pagination.hasMore).toBe(true);

        const p2 = await apiJson(
          `${backend.baseUrl}/api/v1/conversations/${convId}/messages?limit=2&cursor=${p1.body.pagination.nextCursor}`,
          { headers: { "x-tenant-id": tenantA } }
        );
        expect(p2.status).toBe(200);
        expect(p2.body.data).toHaveLength(2);
        expect(p2.body.pagination.hasMore).toBe(true);

        const p3 = await apiJson(
          `${backend.baseUrl}/api/v1/conversations/${convId}/messages?limit=2&cursor=${p2.body.pagination.nextCursor}`,
          { headers: { "x-tenant-id": tenantA } }
        );
        expect(p3.status).toBe(200);
        expect(p3.body.data).toHaveLength(1);
        expect(p3.body.pagination.hasMore).toBe(false);
        expect(p3.body.pagination.nextCursor).toBeNull();

        const collected = [...p1.body.data, ...p2.body.data, ...p3.body.data].map(
          (m: { messageId: string }) => m.messageId
        );
        expect(collected).toEqual(createdIds);

        // Metrics check
        const metrics = await apiJson(`${backend.baseUrl}/metrics`);
        expect(metrics.status).toBe(200);
        expect(metrics.body.data.messagesCreated).toBeGreaterThanOrEqual(6);
      });

      it("handles concurrent duplicate eventId and concurrent status updates cleanly", async () => {
        const created = await apiJson(`${backend.baseUrl}/api/v1/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tenantId: tenantA,
            conversationId: `conv-conc-${runTag}`,
            to: "+919876543210",
            text: "Concurrency test",
          }),
        });
        expect(created.status).toBe(201);
        const msgId = created.body.data.messageId as string;

        // Fire 5 simultaneous identical webhooks with same eventId
        const dupResults = await Promise.all(
          Array.from({ length: 5 }, () =>
            apiJson(`${backend.baseUrl}/api/v1/webhooks/provider`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                eventId: `evt-race-${runTag}`,
                messageId: msgId,
                status: "SENT",
                occurredAt: "2026-10-16T08:30:00.000Z",
              }),
            })
          )
        );

        expect(dupResults.every((r) => r.status === 200)).toBe(true);
        const appliedCount = dupResults.filter((r) => r.body.data.outcome === "APPLIED").length;
        const dupCount = dupResults.filter(
          (r) => r.body.data.outcome === "DUPLICATE_IGNORED"
        ).length;
        expect(appliedCount).toBe(1);
        expect(dupCount).toBe(4);

        // Fire DELIVERED and READ concurrently
        const [rDeliv, rRead] = await Promise.all([
          apiJson(`${backend.baseUrl}/api/v1/webhooks/provider`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              eventId: `evt-race-deliv-${runTag}`,
              messageId: msgId,
              status: "DELIVERED",
              occurredAt: "2026-10-16T08:31:00.000Z",
            }),
          }),
          apiJson(`${backend.baseUrl}/api/v1/webhooks/provider`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              eventId: `evt-race-read-${runTag}`,
              messageId: msgId,
              status: "READ",
              occurredAt: "2026-10-16T08:32:00.000Z",
            }),
          }),
        ]);
        expect(rDeliv.status).toBe(200);
        expect(rRead.status).toBe(200);

        const afterRace = await apiJson(`${backend.baseUrl}/api/v1/messages/${msgId}`, {
          headers: { "x-tenant-id": tenantA },
        });
        expect(afterRace.status).toBe(200);
        expect(afterRace.body.data.status).toBe("READ");
      });
    });
  }
});
