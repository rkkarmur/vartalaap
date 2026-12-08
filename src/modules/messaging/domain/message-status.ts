export enum MessageStatus {
  QUEUED = "QUEUED",
  SENT = "SENT",
  DELIVERED = "DELIVERED",
  READ = "READ",
  FAILED = "FAILED",
}

export const WEBHOOK_TARGET_STATUSES = [
  MessageStatus.SENT,
  MessageStatus.DELIVERED,
  MessageStatus.READ,
  MessageStatus.FAILED,
] as const;

export type WebhookTargetStatus = (typeof WEBHOOK_TARGET_STATUSES)[number];

/**
 * Forward progression rank for non-failure states.
 * Higher rank strictly dominates lower rank; skipped forward transitions
 * (e.g. QUEUED -> DELIVERED) are permitted when intermediate events arrive late.
 */
const STATUS_RANK: Record<MessageStatus, number> = {
  [MessageStatus.QUEUED]: 0,
  [MessageStatus.SENT]: 1,
  [MessageStatus.DELIVERED]: 2,
  [MessageStatus.READ]: 3,
  [MessageStatus.FAILED]: -1,
};

export interface TransitionDecision {
  allowed: boolean;
  reason:
    | "FORWARD_PROGRESSION"
    | "TERMINAL_FAILURE"
    | "SAME_STATUS"
    | "OUT_OF_ORDER_REGRESSION"
    | "TERMINAL_STATE_LOCKED";
}

/**
 * Evaluates whether a message can transition from `current` to `next`.
 *
 * Rules:
 * 1. `READ` and `FAILED` are terminal states: no further transitions are allowed.
 * 2. Identical status updates (`SENT -> SENT`) are treated as no-op (`SAME_STATUS`).
 * 3. `FAILED` is allowed only from pre-delivery states (`QUEUED` or `SENT`).
 *    Once `DELIVERED` or `READ`, a delayed `FAILED` event is ignored as out-of-order.
 * 4. Positive progression states (`QUEUED < SENT < DELIVERED < READ`) only advance
 *    when `rank(next) > rank(current)`.
 */
export function evaluateStatusTransition(
  current: MessageStatus,
  next: WebhookTargetStatus
): TransitionDecision {
  if (current === MessageStatus.READ || current === MessageStatus.FAILED) {
    return {
      allowed: false,
      reason: current === next ? "SAME_STATUS" : "TERMINAL_STATE_LOCKED",
    };
  }

  if (current === next) {
    return { allowed: false, reason: "SAME_STATUS" };
  }

  if (next === MessageStatus.FAILED) {
    // Only QUEUED and SENT can reach this branch because READ/FAILED returned above.
    if (current === MessageStatus.DELIVERED) {
      return { allowed: false, reason: "OUT_OF_ORDER_REGRESSION" };
    }
    return { allowed: true, reason: "TERMINAL_FAILURE" };
  }

  if (STATUS_RANK[next] > STATUS_RANK[current]) {
    return { allowed: true, reason: "FORWARD_PROGRESSION" };
  }

  return { allowed: false, reason: "OUT_OF_ORDER_REGRESSION" };
}
