export const openApiDocument = {
  openapi: "3.0.3",
  info: {
    title: "Vartalaap Multi-Tenant Messaging API",
    version: "1.0.0",
    description:
      "Simplified multi-tenant messaging platform REST API with idempotent provider webhook ingestion, strict status progression, out-of-order protection, cursor pagination, and TypeORM SQL/NoSQL persistence.",
  },
  servers: [
    {
      url: "http://localhost:3000",
      description: "Local development server",
    },
  ],
  tags: [
    { name: "Messages", description: "Create and query tenant-scoped outbound messages" },
    { name: "Conversations", description: "Paginated conversation history with tenant isolation" },
    { name: "Webhooks", description: "Idempotent external provider delivery-status webhooks" },
    { name: "System", description: "Health check and operational metrics" },
  ],
  components: {
    securitySchemes: {
      TenantHeader: {
        type: "apiKey",
        in: "header",
        name: "x-tenant-id",
        description:
          "Authenticated tenant identifier (simulates API gateway/JWT tenant claim for this exercise).",
      },
    },
    schemas: {
      MessageStatus: {
        type: "string",
        enum: ["QUEUED", "SENT", "DELIVERED", "READ", "FAILED"],
      },
      WebhookTargetStatus: {
        type: "string",
        enum: ["SENT", "DELIVERED", "READ", "FAILED"],
      },
      CreateMessageRequest: {
        type: "object",
        required: ["tenantId", "conversationId", "to", "text"],
        properties: {
          tenantId: { type: "string", example: "tenant-a", minLength: 1, maxLength: 64 },
          conversationId: { type: "string", example: "conv-100", minLength: 1, maxLength: 128 },
          to: { type: "string", example: "+919876543210", minLength: 3, maxLength: 32 },
          text: { type: "string", example: "Your Order has shipped", minLength: 1, maxLength: 4096 },
        },
      },
      MessageRecord: {
        type: "object",
        properties: {
          messageId: { type: "string", example: "msg_7b3c9f2a-1234-4abc-9def-0123456789ab" },
          tenantId: { type: "string", example: "tenant-a" },
          conversationId: { type: "string", example: "conv-100" },
          to: { type: "string", example: "+919876543210" },
          text: { type: "string", example: "Your Order has shipped" },
          status: { $ref: "#/components/schemas/MessageStatus" },
          version: { type: "integer", example: 1 },
          lastEventId: { type: "string", nullable: true, example: "evt-001" },
          statusOccurredAt: { type: "string", format: "date-time", nullable: true },
          sentAt: { type: "string", format: "date-time", nullable: true },
          deliveredAt: { type: "string", format: "date-time", nullable: true },
          readAt: { type: "string", format: "date-time", nullable: true },
          failedAt: { type: "string", format: "date-time", nullable: true },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      MessageResponseEnvelope: {
        type: "object",
        properties: {
          data: { $ref: "#/components/schemas/MessageRecord" },
        },
      },
      PaginatedMessagesResponse: {
        type: "object",
        properties: {
          data: {
            type: "array",
            items: { $ref: "#/components/schemas/MessageRecord" },
          },
          pagination: {
            type: "object",
            properties: {
              limit: { type: "integer", example: 20 },
              hasMore: { type: "boolean", example: false },
              nextCursor: { type: "string", nullable: true, example: null },
            },
          },
        },
      },
      ProviderWebhookRequest: {
        type: "object",
        required: ["eventId", "messageId", "status", "occurredAt"],
        properties: {
          eventId: { type: "string", example: "evt-001", minLength: 1, maxLength: 128 },
          messageId: { type: "string", example: "msg-123", minLength: 1, maxLength: 128 },
          status: { $ref: "#/components/schemas/WebhookTargetStatus" },
          occurredAt: {
            type: "string",
            format: "date-time",
            example: "2026-10-16T08:30:00.000Z",
          },
        },
      },
      ProviderWebhookResponse: {
        type: "object",
        properties: {
          data: {
            type: "object",
            properties: {
              eventId: { type: "string", example: "evt-001" },
              messageId: { type: "string", example: "msg-123" },
              status: { $ref: "#/components/schemas/WebhookTargetStatus" },
              duplicate: { type: "boolean", example: false },
              outcome: {
                type: "string",
                enum: [
                  "QUEUED_FOR_PROCESSING",
                  "APPLIED",
                  "IGNORED_OUT_OF_ORDER",
                  "DUPLICATE_IGNORED",
                  "DEAD_LETTERED",
                ],
              },
              currentMessageStatus: { $ref: "#/components/schemas/MessageStatus" },
            },
          },
        },
      },
      ErrorResponse: {
        type: "object",
        required: ["error"],
        properties: {
          error: {
            type: "object",
            required: ["code", "message"],
            properties: {
              code: {
                type: "string",
                example: "VALIDATION_ERROR",
                description:
                  "Machine-readable error code (e.g. VALIDATION_ERROR, INVALID_JSON, UNAUTHORIZED, FORBIDDEN, MESSAGE_NOT_FOUND, ROUTE_NOT_FOUND, OPTIMISTIC_LOCK_CONFLICT, PAYLOAD_TOO_LARGE, INTERNAL_SERVER_ERROR).",
              },
              message: { type: "string", example: "Request payload validation failed" },
              details: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    field: { type: "string" },
                    message: { type: "string" },
                  },
                },
              },
              correlationId: {
                type: "string",
                example: "a7f2b5e4-4c18-4d91-8a1e-9d1234567890",
              },
            },
          },
        },
      },
      MetricsSnapshot: {
        type: "object",
        properties: {
          messagesCreated: { type: "integer", example: 12 },
          webhooksReceived: { type: "integer", example: 25 },
          webhooksApplied: { type: "integer", example: 18 },
          webhooksDuplicateIgnored: { type: "integer", example: 4 },
          webhooksOutOfOrderIgnored: { type: "integer", example: 2 },
          webhooksUnknownMessage: { type: "integer", example: 1 },
          webhooksValidationFailed: { type: "integer", example: 0 },
          webhooksRetries: { type: "integer", example: 1 },
          webhooksDeadLettered: { type: "integer", example: 0 },
          httpRequestsTotal: { type: "integer", example: 50 },
          httpErrorsTotal: { type: "integer", example: 0 },
        },
      },
      MetricsResponseEnvelope: {
        type: "object",
        required: ["data"],
        properties: {
          data: { $ref: "#/components/schemas/MetricsSnapshot" },
        },
      },
      HealthResponse: {
        type: "object",
        properties: {
          status: { type: "string", enum: ["ok", "degraded"] },
          timestamp: { type: "string", format: "date-time" },
          uptimeSeconds: { type: "integer" },
          database: {
            type: "object",
            properties: {
              status: { type: "string", enum: ["up", "down"] },
              driver: { type: "string", enum: ["sqlite", "postgres", "mysql", "mongodb"] },
              latencyMs: { type: "number" },
            },
          },
        },
      },
    },
  },
  paths: {
    "/api/v1/messages": {
      post: {
        tags: ["Messages"],
        summary: "Create and queue a new message",
        description:
          "Validates the payload, generates a message ID, persists the message with status QUEUED, and returns the created record.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CreateMessageRequest" },
            },
          },
        },
        responses: {
          "201": {
            description: "Message queued",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MessageResponseEnvelope" },
              },
            },
          },
          "400": {
            description: "Validation error",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } },
            },
          },
          "403": {
            description: "Tenant header mismatch",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } },
            },
          },
          "413": {
            description: "Request JSON payload exceeds 256kb limit",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } },
            },
          },
          "500": {
            description: "Unexpected internal server error",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } },
            },
          },
        },
      },
    },
    "/api/v1/messages/{messageId}": {
      get: {
        tags: ["Messages"],
        summary: "Get message details and current status",
        security: [{ TenantHeader: [] }],
        parameters: [
          {
            name: "messageId",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": {
            description: "Message details",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MessageResponseEnvelope" },
              },
            },
          },
          "401": {
            description: "Missing x-tenant-id header",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } },
            },
          },
          "404": {
            description: "Message not found for tenant",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } },
            },
          },
        },
      },
    },
    "/api/v1/conversations/{conversationId}/messages": {
      get: {
        tags: ["Conversations"],
        summary: "List conversation messages with stable cursor pagination",
        security: [{ TenantHeader: [] }],
        parameters: [
          {
            name: "conversationId",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
          {
            name: "limit",
            in: "query",
            required: false,
            schema: { type: "integer", minimum: 1, maximum: 100, default: 20 },
          },
          {
            name: "cursor",
            in: "query",
            required: false,
            schema: { type: "string" },
          },
        ],
        responses: {
          "200": {
            description: "Chronological page of conversation messages",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/PaginatedMessagesResponse" },
              },
            },
          },
          "400": {
            description: "Invalid query parameters or cursor",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } },
            },
          },
          "401": {
            description: "Missing x-tenant-id header",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } },
            },
          },
        },
      },
    },
    "/api/v1/webhooks/provider": {
      post: {
        tags: ["Webhooks"],
        summary: "Ingest an idempotent provider delivery-status webhook",
        description:
          "Persists the webhook event before acknowledging, enforces eventId idempotency, prevents backwards/out-of-order status transitions, and returns 404 for unknown message IDs.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ProviderWebhookRequest" },
            },
          },
        },
        responses: {
          "200": {
            description: "Webhook processed or duplicate ignored (inline mode)",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ProviderWebhookResponse" },
              },
            },
          },
          "202": {
            description: "Webhook persisted and queued for async processing (async mode)",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ProviderWebhookResponse" },
              },
            },
          },
          "400": {
            description: "Invalid webhook payload",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } },
            },
          },
          "404": {
            description: "Target messageId not found",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } },
            },
          },
          "413": {
            description: "Request JSON payload exceeds 256kb limit",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } },
            },
          },
          "500": {
            description: "Unexpected internal server error or dead-lettered webhook",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } },
            },
          },
        },
      },
    },
    "/health": {
      get: {
        tags: ["System"],
        summary: "Service and database health check",
        responses: {
          "200": {
            description: "Service and database healthy",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/HealthResponse" } },
            },
          },
          "503": {
            description: "Database connectivity degraded",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/HealthResponse" } },
            },
          },
        },
      },
    },
    "/metrics": {
      get: {
        tags: ["System"],
        summary: "Operational counters for volume and failures",
        responses: {
          "200": {
            description: "Metrics snapshot",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MetricsResponseEnvelope" },
              },
            },
          },
        },
      },
    },
  },
};
