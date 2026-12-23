CREATE TABLE "sessions" (
  "id" BIGSERIAL PRIMARY KEY,
  "token_hash" TEXT NOT NULL UNIQUE,
  "user_id" BIGINT NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");
