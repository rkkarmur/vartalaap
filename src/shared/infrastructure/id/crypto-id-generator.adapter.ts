import { randomUUID } from "node:crypto";
import { IdGeneratorPort } from "../../ports/id-generator.port";

export class CryptoIdGeneratorAdapter implements IdGeneratorPort {
  generateMessageId(): string {
    return `msg_${randomUUID()}`;
  }

  generateCorrelationId(): string {
    return randomUUID();
  }
}
