import { describe, expect, it, vi } from "vitest";
import { MessageStatus } from "../../src/modules/messaging/domain/message-status";
import { InProcessWebhookQueueAdapter } from "../../src/modules/messaging/infrastructure/queue/in-process-webhook-queue.adapter";
import { ProcessWebhookEventUseCase } from "../../src/modules/messaging/usecases/process-webhook-event.usecase";
import { OptimisticLockError } from "../../src/shared/domain/app-error";
import { InMemoryMetricsAdapter } from "../../src/shared/infrastructure/metrics/in-memory-metrics.adapter";
import { LoggerPort } from "../../src/shared/ports/logger.port";

function createSilentLogger(): LoggerPort {
  return {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  };
}

describe("InProcessWebhookQueueAdapter", () => {
  it("retries transient OptimisticLockError with backoff and succeeds", async () => {
    const execute = vi
      .fn()
      .mockRejectedValueOnce(new OptimisticLockError())
      .mockRejectedValueOnce(new OptimisticLockError())
      .mockResolvedValueOnce({
        outcome: "APPLIED" as const,
        currentMessageStatus: MessageStatus.DELIVERED,
      });

    const markDeadLettered = vi.fn();
    const useCase = { execute, markDeadLettered } as unknown as ProcessWebhookEventUseCase;
    const metrics = new InMemoryMetricsAdapter();
    const queue = new InProcessWebhookQueueAdapter(useCase, createSilentLogger(), metrics, {
      maxRetries: 3,
      baseDelayMs: 5,
    });

    const result = await queue.enqueueAndWait({ eventId: "evt-retry-1" });

    expect(result).toEqual({
      outcome: "APPLIED",
      currentMessageStatus: MessageStatus.DELIVERED,
    });
    expect(execute).toHaveBeenCalledTimes(3);
    expect(markDeadLettered).not.toHaveBeenCalled();
    expect(metrics.getSnapshot().webhooksRetries).toBe(2);
    expect(queue.getDeadLetterQueue()).toHaveLength(0);
  });

  it("moves job to Dead Letter Queue when retries are exhausted", async () => {
    const execute = vi.fn().mockRejectedValue(new Error("Simulated DB lock failure"));
    const markDeadLettered = vi.fn().mockResolvedValue(undefined);
    const useCase = { execute, markDeadLettered } as unknown as ProcessWebhookEventUseCase;
    const metrics = new InMemoryMetricsAdapter();
    const queue = new InProcessWebhookQueueAdapter(useCase, createSilentLogger(), metrics, {
      maxRetries: 2,
      baseDelayMs: 5,
    });

    const result = await queue.enqueueAndWait({ eventId: "evt-dlq-1" });

    expect(result).toEqual({ outcome: "DEAD_LETTERED" });
    expect(execute).toHaveBeenCalledTimes(3);
    expect(markDeadLettered).toHaveBeenCalledWith("evt-dlq-1", 3, "Simulated DB lock failure");
    expect(queue.getDeadLetterQueue()).toHaveLength(1);
    expect(queue.getDeadLetterQueue()[0].eventId).toBe("evt-dlq-1");
  });
});
