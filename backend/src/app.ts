import express from "express";
import orderRouter from "./routes/order.route.js";
import cartRouter from "./routes/cart.route.js";
import addressRouter from "./routes/address.route.js";
import checkoutRouter from "./routes/checkout.route.js";
import adminRouter from "./routes/admin.route.js";
import authRouter from "./routes/auth.route.js";
import { checkOrigin } from "./middlewares/origin.middleware.js";
import { handleError } from "./middlewares/error.middleware.js";
import productRouter from "./routes/product.route.js";
import categoryRouter from "./routes/category.route.js";
import healthRouter from "./routes/health.route.js";
import { config } from "./config/env.js";
import { listPublic as listPublicReviews } from "./controller/customer-review.controller.js";
import { webhook as deliveryWebhook } from "./controller/shipping.controller.js";

const app = express();
app.disable("x-powered-by");
if (config.TRUST_PROXY_HOPS > 0) app.set("trust proxy", config.TRUST_PROXY_HOPS);
// PostgreSQL bigint IDs are returned as strings to avoid losing precision in JavaScript.
app.set("json replacer", (_key: string, value: unknown) => (typeof value === "bigint" ? value.toString() : value));
app.use(express.json({ limit: "100kb" }));
app.use(checkOrigin);
app.post("/api/delivery/updates", deliveryWebhook);
app.use("/api/auth", authRouter);
app.use("/api/cart", cartRouter);
app.use("/api/orders", orderRouter);
app.use("/api/checkout", checkoutRouter);
app.use("/api/addresses", addressRouter);
app.use("/api/admin", adminRouter);
app.use("/api/health", healthRouter);
app.use("/api/products", productRouter);
app.use("/api/categories", categoryRouter);
app.get("/api/reviews", listPublicReviews);
app.use(handleError);

export default app;
