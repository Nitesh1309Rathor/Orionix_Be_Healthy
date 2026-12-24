ALTER TABLE "customer_reviews" ADD COLUMN "sample_key" TEXT;
CREATE UNIQUE INDEX "customer_reviews_sample_key_key" ON "customer_reviews"("sample_key");
