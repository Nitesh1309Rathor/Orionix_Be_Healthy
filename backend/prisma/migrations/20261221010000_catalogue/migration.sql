CREATE TABLE "categories" (
  "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL UNIQUE,
  "description" TEXT
);

ALTER TABLE "products"
  ADD COLUMN "description" TEXT,
  ADD COLUMN "stock" INTEGER NOT NULL DEFAULT 0 CHECK ("stock" >= 0),
  ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN "category_id" BIGINT REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "products_category_id_idx" ON "products"("category_id");

CREATE TABLE "product_images" (
  "id" BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  "url" TEXT NOT NULL,
  "alt_text" TEXT,
  "position" INTEGER NOT NULL DEFAULT 0,
  "product_id" BIGINT NOT NULL REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "product_images_product_id_position_idx" ON "product_images"("product_id", "position");
