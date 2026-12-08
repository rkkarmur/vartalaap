import { MetricsPort, MetricsSnapshot } from "../../ports/metrics.port";

/**
 * Thread-safe in-process metrics counter adapter for messaging volume and failures.
 */
export class InMemoryMetricsAdapter implements MetricsPort {
  private state: MetricsSnapshot = {
    messagesCreated: 0,
    webhooksReceived: 0,
    webhooksApplied: 0,
    webhooksDuplicateIgnored: 0,
    webhooksOutOfOrderIgnored: 0,
    webhooksUnknownMessage: 0,
    webhooksValidationFailed: 0,
    webhooksRetries: 0,
    webhooksDeadLettered: 0,
    httpRequestsTotal: 0,
    httpErrorsTotal: 0,
  };

  increment(metric: keyof MetricsSnapshot, by = 1): void {
    this.state[metric] += by;
  }

  getSnapshot(): MetricsSnapshot {
    return { ...this.state };
  }
}
