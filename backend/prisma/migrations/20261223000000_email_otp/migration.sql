ALTER TABLE "email_verifications" ADD COLUMN "otp_hash" TEXT;
ALTER TABLE "email_verifications" ADD COLUMN "otp_attempts" INTEGER NOT NULL DEFAULT 0;
