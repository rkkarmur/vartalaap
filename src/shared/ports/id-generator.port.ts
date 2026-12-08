export interface IdGeneratorPort {
  generateMessageId(): string;
  generateCorrelationId(): string;
}
