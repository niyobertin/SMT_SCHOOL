import { Router } from "express";
import { getCpaPlanBySlug, getCpaPlans } from "../controller/cpaPlan.controller";

const router = Router();

router.get("/", getCpaPlans);
router.get("/:slug", getCpaPlanBySlug);

export default router;
