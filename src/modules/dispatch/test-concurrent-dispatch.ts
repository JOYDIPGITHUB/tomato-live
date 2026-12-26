
import "dotenv/config";
import { prisma } from "../../config/database.js";
import { dispatchQueue } from "./dispatch.queue.js";

const ORDER_ID = "REPLACE_WITH_A_READY_ORDER_ID";

async function main() {
  try {
    const order = await prisma.order.findUnique({
      where: { id: ORDER_ID },
    });

    if (!order) {
      throw new Error("Test order not found");
    }

    if (order.status !== "READY" || order.assignedRiderId) {
      throw new Error("Test order must be READY and unassigned");
    }

    // Queue a dispatch job for the existing READY order.
    const job = await dispatchQueue.add(
      "dispatch-order",
      { orderId: ORDER_ID },
      {
        jobId: `capacity-retry-test-${Date.now()}`,
      }
    );

    console.log("Dispatch job queued:", job.id);
    console.log("Waiting for worker to process the job...");

  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
