
import { Router } from "express";
import { UserRole } from "../../../generated/prisma/client.js";
import {
  authenticate,
  authorize,
} from "../../middleware/auth.middleware.js";
import { askSupport } from "./support.controller.js";

const router = Router();

router.post(
  "/ask",
  authenticate,
  authorize(
    UserRole.CUSTOMER,
    UserRole.RESTAURANT,
    UserRole.RIDER,
    UserRole.ADMIN
  ),
  askSupport
);

export default router;
