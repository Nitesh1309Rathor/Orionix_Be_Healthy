import { Router } from "express";
import { preview } from "../controller/checkout.controller.js";
import { requireAuth, requireCustomer, requireVerifiedEmail } from "../middlewares/auth.middleware.js";
import { resolveCartOwner } from "../middlewares/cart.middleware.js";

const checkoutRouter = Router();

checkoutRouter.use(requireAuth, requireCustomer, requireVerifiedEmail, resolveCartOwner);
checkoutRouter.post("/preview", preview);

export default checkoutRouter;
