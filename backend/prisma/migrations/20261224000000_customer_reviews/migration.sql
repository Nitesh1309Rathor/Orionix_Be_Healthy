CREATE TABLE "customer_reviews" (
    "id" BIGSERIAL NOT NULL,
    "author_name" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "rating" INTEGER NOT NULL CHECK ("rating" BETWEEN 1 AND 5),
    "photo_url" TEXT,
    "product_name" TEXT,
    "reviewed_at" TIMESTAMPTZ(6) NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "customer_reviews_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "customer_reviews_published_reviewed_at_idx" ON "customer_reviews"("published", "reviewed_at");
