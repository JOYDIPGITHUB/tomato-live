import { Router } from "express";
import { UserRole } from "../../../generated/prisma/client.js";
import {
  authenticate,
  authorize,
} from "../../middleware/auth.middleware.js";
import {
  createOrder,
  getOrder,
  updateOrderStatus,
  trackOrder,
} from "./order.controller.js";

const router = Router();

router.post(
  "/",
  authenticate,
  authorize(UserRole.CUSTOMER),
  createOrder
);

router.get(
  "/:id",
  authenticate,
  getOrder
);

router.post(
  "/:id/status",
  authenticate,
  updateOrderStatus
);

router.get(
  "/:id/track",
  authenticate,
  trackOrder
);

export default router;