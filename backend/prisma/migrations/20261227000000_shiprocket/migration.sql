CREATE TABLE "shipping_jobs" (
    "id" BIGSERIAL NOT NULL,
    "order_id" BIGINT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'QUEUED',
    "failed_step" TEXT,
    "error" TEXT,
    "provider_order_id" TEXT,
    "shipment_id" TEXT,
    "awb" TEXT,
    "courier" TEXT,
    "tracking_status" TEXT,
    "tracking_code" INTEGER,
    "pickup_date" TEXT,
    "weight_kg" DOUBLE PRECISION NOT NULL,
    "length_cm" DOUBLE PRECISION NOT NULL,
    "breadth_cm" DOUBLE PRECISION NOT NULL,
    "height_cm" DOUBLE PRECISION NOT NULL,
    "next_check_at" TIMESTAMPTZ(6),
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "shipping_jobs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "shipping_jobs_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "shipping_jobs_order_id_key" ON "shipping_jobs"("order_id");
CREATE UNIQUE INDEX "shipping_jobs_awb_key" ON "shipping_jobs"("awb");
CREATE INDEX "shipping_jobs_state_next_check_at_idx" ON "shipping_jobs"("state", "next_check_at");
