ALTER TABLE "email_verifications" ADD COLUMN "sending_at" TIMESTAMPTZ(6);

CREATE TABLE "auth_rate_limits" (
  "key" TEXT PRIMARY KEY,
  "count" INTEGER NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL
);
CREATE INDEX "auth_rate_limits_expires_at_idx" ON "auth_rate_limits" ("expires_at");
