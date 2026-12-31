ALTER TABLE "payments" ADD COLUMN "recovery_reason" TEXT;

-- Treat older pending payments without a saved URL as possibly initiated.
-- Their historical initiation state cannot be established from the URL alone.
UPDATE "payments"
SET "initiation_lease_until" = "created_at"
WHERE "provider" = 'PHONEPE' AND "status" = 'PENDING'
  AND "checkout_url" IS NULL AND "initiation_lease_until" IS NULL;
