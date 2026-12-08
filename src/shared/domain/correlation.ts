import { AsyncLocalStorage } from "node:async_hooks";

export interface CorrelationStore {
  correlationId: string;
  tenantId?: string;
}

const correlationStorage = new AsyncLocalStorage<CorrelationStore>();

export function runWithCorrelation<T>(store: CorrelationStore, fn: () => T): T {
  return correlationStorage.run(store, fn);
}

export function getCorrelationContext(): CorrelationStore | undefined {
  return correlationStorage.getStore();
}
