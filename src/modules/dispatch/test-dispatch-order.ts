import "dotenv/config";
import { dispatchOrder } from "./dispatch.service.js";
import { prisma } from "../../config/database.js";
import { redis } from "../../config/redis.js";

const main = async () => {
  try {
    const result = await dispatchOrder(
      "69d041ff-5c45-45dc-a0e3-7d2fffd9d76f"
    );

    console.log("Dispatch result:", result);
  } finally {
    await prisma.$disconnect();
    await redis.quit();
  }
};

main().catch(console.error);