
import "dotenv/config";
import app from "./app.js";
import { prisma } from "./config/database.js";
import { dispatchWorker } from "./modules/dispatch/dispatch.worker.js";

const PORT = Number(process.env.PORT) || 3000;

const server = app.listen(PORT, () => {
  console.log(`Tomato Live API running at http://localhost:${PORT}`);
  console.log("Tomato Live dispatch worker started");
});

async function shutdown() {
  console.log("Shutting down Tomato Live API...");

  server.close(async () => {
    try {
      await dispatchWorker.close();
      console.log("Dispatch worker closed");

      await prisma.$disconnect();
      console.log("Database connection closed");

      process.exit(0);
    } catch (error) {
      console.error("Error during shutdown:", error);
      process.exit(1);
    }
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
