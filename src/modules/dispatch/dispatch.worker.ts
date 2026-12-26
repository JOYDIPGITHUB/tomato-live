
import { Worker } from "bullmq";
import { redis } from "../../config/redis.js";
import {
  DISPATCH_QUEUE_NAME,
  scheduleOfferTimeoutDispatch,
  scheduleCapacityRetry,
} from "./dispatch.queue.js";
import { dispatchOrder } from "./dispatch.service.js";

interface DispatchJobData {
  orderId: string;
}

export const dispatchWorker = new Worker<DispatchJobData>(
  DISPATCH_QUEUE_NAME,
  async (job) => {
    const { orderId } = job.data;

    console.log(`Processing dispatch for order: ${orderId}`);

    const result = await dispatchOrder(orderId);

    console.log(
      `Dispatch result for order ${orderId}:`,
      result
    );

    if (result.offered && result.offerId) {
      // Retry after the current offer expires.
      await scheduleOfferTimeoutDispatch(
        orderId,
        result.offerId
      );

      console.log(
        `Scheduled offer-timeout redispatch for order ${orderId}`
      );
    } else if (
     !result.offered &&
  (
    result.reason === "No eligible rider with available capacity" ||
    result.reason === "No nearby riders found"
  )
    ) {
      // Retry when rider capacity may become available.
      await scheduleCapacityRetry(orderId);

      console.log(
        `Scheduled capacity retry for order ${orderId} in 15 seconds`
      );
    }

    return result;
  },
  {
    connection: redis,
    concurrency: 10,
  }
);

dispatchWorker.on("completed", (job, result) => {
  console.log(`Dispatch job ${job.id} completed:`, result);
});

dispatchWorker.on("failed", (job, error) => {
  console.error(
    `Dispatch job ${job?.id} failed:`,
    error.message
  );
});

dispatchWorker.on("error", (error) => {
  console.error("Dispatch worker error:", error);
});
