
import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import swaggerUi from "swagger-ui-express";

import { prisma } from "./config/database.js";
import { openapiSpec } from "./config/openapi.js";

import authRoutes from "./modules/auth/auth.routes.js";
import orderRoutes from "./modules/orders/order.routes.js";
import paymentRoutes from "./modules/payments/payment.routes.js";
import riderRoutes from "./modules/riders/rider.routes.js";
import supportRoutes from "./modules/support/support.routes.js";
import evaluationRoutes from "./modules/evaluation/evaluation.routes.js";

const app = express();

// Middleware
app.use(cors());

app.use(
  express.json({
    verify: (req, _res, buffer) => {
      (req as Request & { rawBody?: Buffer }).rawBody =
        Buffer.from(buffer);
    },
  })
);

// API documentation
app.get("/openapi.json", (_req: Request, res: Response) => {
  res.json(openapiSpec);
});

app.use(
  "/docs",
  swaggerUi.serve,
  swaggerUi.setup(openapiSpec)
);

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/riders", riderRoutes);
app.use("/api/support", supportRoutes);
app.use("/api/eval", evaluationRoutes);

// Root endpoint
app.get("/", (_req: Request, res: Response) => {
  res.json({
    success: true,
    message: "Tomato Live API is running",
    version: "1.0.0",
  });
});

// Health check
app.get("/health", async (_req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      success: true,
      message: "Server and database are healthy",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      success: false,
      message: "Database connection failed",
      database: "disconnected",
    });
  }
});

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

// Global error handler
app.use(
  (
    err: Error,
    _req: Request,
    res: Response,
    _next: NextFunction
  ) => {
    console.error(err);

    res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
);

export default app;
