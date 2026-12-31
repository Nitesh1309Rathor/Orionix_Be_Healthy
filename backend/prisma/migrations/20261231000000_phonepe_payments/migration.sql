-- Preserve whether an online checkout came from Buy now when clearing the bag after payment.
ALTER TABLE "orders" ADD COLUMN "buy_now" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "payments" ADD COLUMN "checkout_url" TEXT;
