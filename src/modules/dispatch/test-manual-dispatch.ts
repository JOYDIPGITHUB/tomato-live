import "dotenv/config";
import { dispatchQueue } from "./dispatch.queue.js";

const job = await dispatchQueue.add(
  "dispatch-order",
  {
    orderId: "1a4b05e3-9156-47c4-8bb7-e71836d393b0",
  },
  {
    jobId: `manual-retry-${Date.now()}`,
  }
);

console.log("Dispatch job queued:", job.id);

await dispatchQueue.close();