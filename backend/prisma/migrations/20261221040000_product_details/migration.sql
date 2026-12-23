ALTER TABLE "products"
  ADD COLUMN "compare_at_paise" INTEGER CHECK ("compare_at_paise" IS NULL OR "compare_at_paise" >= 0),
  ADD COLUMN "features" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "good_for" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "safety_note" TEXT;
