
import type { OrderStatus } from "../../../generated/prisma/client.js";

const DELAY_THRESHOLDS_MINUTES: Partial<
  Record<OrderStatus, number>
> = {
  PLACED: 10,
  ACCEPTED: 15,
  READY: 10,
  PICKED_UP: 30,
};

type OrderHistoryEntry = {
  status: OrderStatus;
  createdAt: Date;
};

type SupportOrderData = {
  status: OrderStatus;
  createdAt: Date;
  history: OrderHistoryEntry[];
};

export function analyzeOrderDelay(order: SupportOrderData) {
  const latestStatusEntry = [...order.history]
    .filter((entry) => entry.status === order.status)
    .sort(
      (a, b) =>
        b.createdAt.getTime() - a.createdAt.getTime()
    )[0];

  const statusStartedAt =
    latestStatusEntry?.createdAt ?? order.createdAt;

  const elapsedMinutes = Math.max(
    0,
    Math.floor(
      (Date.now() - statusStartedAt.getTime()) / 60000
    )
  );

  const threshold =
    DELAY_THRESHOLDS_MINUTES[order.status];

  if (threshold === undefined) {
    return {
      delayed: false,
      reason: "NO_ACTIVE_DELIVERY_STAGE",
      elapsedMinutes,
      thresholdMinutes: null,
      explanation:
        "The order is completed or cancelled. No active delivery delay is being assessed.",
    };
  }

  const delayed = elapsedMinutes > threshold;

  const reasonByStatus: Partial<Record<OrderStatus, string>> = {
    PLACED: "RESTAURANT_ACCEPTANCE_PENDING",
    ACCEPTED: "RESTAURANT_PREPARATION",
    READY: "RIDER_ASSIGNMENT_OR_PICKUP",
    PICKED_UP: "DELIVERY_IN_PROGRESS",
  };

  return {
    delayed,
    reason: delayed
      ? reasonByStatus[order.status] ?? "UNKNOWN"
      : "WITHIN_EXPECTED_THRESHOLD",
    elapsedMinutes,
    thresholdMinutes: threshold,
    statusStartedAt,
    explanation: delayed
      ? `The order has remained in ${order.status} for ${elapsedMinutes} minutes, exceeding the ${threshold}-minute threshold.`
      : `The order has remained in ${order.status} for ${elapsedMinutes} minutes and is within the ${threshold}-minute threshold.`,
  };
}
