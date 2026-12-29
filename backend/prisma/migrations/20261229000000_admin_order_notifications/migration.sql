CREATE TABLE "admin_order_notifications" (
  "id" BIGSERIAL PRIMARY KEY,
  "order_id" BIGINT NOT NULL UNIQUE REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "recipient" TEXT,
  "sender" TEXT,
  "subject" TEXT,
  "body" TEXT,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "first_attempt_at" TIMESTAMPTZ(6),
  "next_attempt_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "locked_until" TIMESTAMPTZ(6),
  "lock_token" TEXT,
  "last_error" TEXT,
  "sent_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "admin_order_notifications_status_next_attempt_at_idx" ON "admin_order_notifications"("status", "next_attempt_at");
