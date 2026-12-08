export interface MetricsSnapshot {
  messagesCreated: number;
  webhooksReceived: number;
  webhooksApplied: number;
  webhooksDuplicateIgnored: number;
  webhooksOutOfOrderIgnored: number;
  webhooksUnknownMessage: number;
  webhooksValidationFailed: number;
  webhooksRetries: number;
  webhooksDeadLettered: number;
  httpRequestsTotal: number;
  httpErrorsTotal: number;
}

/**
 * Application metrics port for tracking messaging volume, webhook outcomes, and failures.
 */
export interface MetricsPort {
  increment(metric: keyof MetricsSnapshot, by?: number): void;
  getSnapshot(): MetricsSnapshot;
}
