-- Move the existing catalogue's pre-offer selling price up by INR 50 per unit.
-- The welcome offer subsequently deducts INR 50 once per order, not per unit.
-- This changes live product prices; review catalogue and deployment sequencing first.
UPDATE "products" SET "price_paise" = "price_paise" + 5000;
