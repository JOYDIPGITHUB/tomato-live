
import { Router } from "express";
import { createEvalActors } from "./evaluation.controller.js";

const router = Router();

router.post("/actors", createEvalActors);

export default router;
