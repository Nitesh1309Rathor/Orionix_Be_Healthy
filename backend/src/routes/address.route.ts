import { Router } from "express";
import { requireAuth, requireCustomer } from "../middlewares/auth.middleware.js";
import * as addresses from "../controller/address.controller.js";

const addressRouter = Router();
addressRouter.use(requireAuth, requireCustomer);
addressRouter.get("/", addresses.list);
addressRouter.post("/", addresses.create);
export default addressRouter;
