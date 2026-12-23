import { Router } from "express";
import * as cartController from "../controller/cart.controller.js";
import { requireAuth } from "../middlewares/auth.middleware.js";
import { resolveCartOwner } from "../middlewares/cart.middleware.js";

const cartRouter = Router();

cartRouter.use(resolveCartOwner);
cartRouter.get("/", cartController.get);
cartRouter.post("/items", cartController.add);
cartRouter.post("/merge", requireAuth, cartController.merge);
cartRouter.patch("/items/:productId", cartController.update);
cartRouter.delete("/items/:productId", cartController.remove);
cartRouter.delete("/", cartController.clear);

export default cartRouter;
