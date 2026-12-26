
import { Queue } from "bullmq";
import { redis } from "../../config/redis.js";
import { randomUUID } from "node:crypto";

export const DISPATCH_QUEUE_NAME = "order-dispatch";
export const OFFER_TIMEOUT_MS = 30 * 1000;

export const dispatchQueue = new Queue(DISPATCH_QUEUE_NAME, {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: "exponential",
      delay: 1000,
    },
    removeOnComplete: 1000,
    removeOnFail: 5000,
  },
});

export async function enqueueOrderDispatch(orderId: string) {
  await dispatchQueue.add(
    "dispatch-order",
    { orderId },
    {
      jobId: `dispatch-${orderId}`,
    }
  );
}

export async function scheduleOfferTimeoutDispatch(
  orderId: string,
  offerId: string
) {
  await dispatchQueue.add(
    "dispatch-order",
    { orderId },
    {
      jobId: `dispatch-timeout-${offerId}`,
      delay: OFFER_TIMEOUT_MS + 500,
    }
  );
}

export async function scheduleCapacityRetry(orderId: string) {
  await dispatchQueue.add(
    "dispatch-order",
    { orderId },
    {
      jobId: `dispatch-capacity-${orderId}-${randomUUID()}`,
      delay: 15 * 1000,
    }
  );
}
