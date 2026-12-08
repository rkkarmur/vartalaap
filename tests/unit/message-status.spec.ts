import { describe, expect, it } from "vitest";
import {
  evaluateStatusTransition,
  MessageStatus,
} from "../../src/modules/messaging/domain/message-status";

describe("evaluateStatusTransition", () => {
  it("allows normal forward progression QUEUED -> SENT -> DELIVERED -> READ", () => {
    expect(evaluateStatusTransition(MessageStatus.QUEUED, MessageStatus.SENT)).toEqual({
      allowed: true,
      reason: "FORWARD_PROGRESSION",
    });
    expect(evaluateStatusTransition(MessageStatus.SENT, MessageStatus.DELIVERED)).toEqual({
      allowed: true,
      reason: "FORWARD_PROGRESSION",
    });
    expect(evaluateStatusTransition(MessageStatus.DELIVERED, MessageStatus.READ)).toEqual({
      allowed: true,
      reason: "FORWARD_PROGRESSION",
    });
  });

  it("allows forward skip transitions when intermediate events arrive out of order", () => {
    expect(evaluateStatusTransition(MessageStatus.QUEUED, MessageStatus.DELIVERED)).toEqual({
      allowed: true,
      reason: "FORWARD_PROGRESSION",
    });
    expect(evaluateStatusTransition(MessageStatus.QUEUED, MessageStatus.READ)).toEqual({
      allowed: true,
      reason: "FORWARD_PROGRESSION",
    });
  });

  it("rejects backward / out-of-order regressions", () => {
    expect(evaluateStatusTransition(MessageStatus.DELIVERED, MessageStatus.SENT)).toEqual({
      allowed: false,
      reason: "OUT_OF_ORDER_REGRESSION",
    });
    expect(evaluateStatusTransition(MessageStatus.READ, MessageStatus.SENT)).toEqual({
      allowed: false,
      reason: "TERMINAL_STATE_LOCKED",
    });
    expect(evaluateStatusTransition(MessageStatus.READ, MessageStatus.DELIVERED)).toEqual({
      allowed: false,
      reason: "TERMINAL_STATE_LOCKED",
    });
  });

  it("enforces FAILED rules: allowed from QUEUED/SENT, blocked from DELIVERED/READ, and terminal once FAILED", () => {
    expect(evaluateStatusTransition(MessageStatus.QUEUED, MessageStatus.FAILED)).toEqual({
      allowed: true,
      reason: "TERMINAL_FAILURE",
    });
    expect(evaluateStatusTransition(MessageStatus.SENT, MessageStatus.FAILED)).toEqual({
      allowed: true,
      reason: "TERMINAL_FAILURE",
    });
    expect(evaluateStatusTransition(MessageStatus.DELIVERED, MessageStatus.FAILED)).toEqual({
      allowed: false,
      reason: "OUT_OF_ORDER_REGRESSION",
    });
    expect(evaluateStatusTransition(MessageStatus.FAILED, MessageStatus.DELIVERED)).toEqual({
      allowed: false,
      reason: "TERMINAL_STATE_LOCKED",
    });
  });

  it("treats identical status transitions as no-op", () => {
    expect(evaluateStatusTransition(MessageStatus.SENT, MessageStatus.SENT)).toEqual({
      allowed: false,
      reason: "SAME_STATUS",
    });
  });
});
