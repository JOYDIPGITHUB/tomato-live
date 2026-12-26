
import "dotenv/config";
import { prisma } from "../../config/database.js";
import { dispatchQueue } from "./dispatch.queue.js";

const ORDER_ID = "5fbfd665-6e82-4cdb-b456-f23fcc21fcfa";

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

    const job = await dispatchQueue.add(
      "dispatch-order",
      { orderId: ORDER_ID },
      {
        jobId: `capacity-retry-test-${Date.now()}`,
      }
    );

    console.log("Dispatch job queued:", job.id);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
