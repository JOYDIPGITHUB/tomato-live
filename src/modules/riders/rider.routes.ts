
import { Router } from "express";
import { UserRole } from "../../../generated/prisma/client.js";
import { authenticate, authorize } from "../../middleware/auth.middleware.js";
import {
  updateRiderLocation,
  getRiderOffers,
  acceptRiderOffer,
} from "./rider.controller.js";

const router = Router();

router.post(
  "/:id/location",
  authenticate,
  authorize(UserRole.RIDER),
  updateRiderLocation
);

router.get(
  "/:id/offers",
  authenticate,
  authorize(UserRole.RIDER),
  getRiderOffers
);

router.post(
  "/:id/offers/:offerId/accept",
  authenticate,
  authorize(UserRole.RIDER),
  acceptRiderOffer
);

export default router;
