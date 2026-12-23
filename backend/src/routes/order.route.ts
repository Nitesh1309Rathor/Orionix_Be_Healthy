import { Router } from "express";
import { requireAuth, requireCustomer, requireVerifiedEmail } from "../middlewares/auth.middleware.js";
import * as orders from "../controller/order.controller.js";

const orderRouter = Router();
orderRouter.use(requireAuth);
orderRouter.use(requireCustomer);
orderRouter.get("/", orders.listMine);
orderRouter.get("/:orderNumber", orders.getMine);
orderRouter.post("/:orderNumber/cancel", orders.cancelMine);
orderRouter.post("/", requireVerifiedEmail, orders.place);
export default orderRouter;
