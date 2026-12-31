import { Router } from "express";
import { requireAuth, requireCustomer, requireVerifiedEmail } from "../middlewares/auth.middleware.js";
import { start, verify, resume } from "../controller/phonepe.controller.js";

const router = Router();
router.use(requireAuth, requireCustomer, requireVerifiedEmail);
router.post("/start", start);
router.post("/:orderNumber/verify", verify);
router.post("/:orderNumber/resume", resume);
export default router;
