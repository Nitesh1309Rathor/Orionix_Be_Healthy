ALTER TABLE "payments" ADD COLUMN "next_check_at" TIMESTAMPTZ(6);
CREATE INDEX "payments_provider_status_next_check_at_idx" ON "payments"("provider", "status", "next_check_at");
