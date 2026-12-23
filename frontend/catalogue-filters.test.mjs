import assert from "node:assert/strict";
import test from "node:test";
import { categoryOptions, filterProducts } from "./lib/catalogue-filters.ts";

const categories = [
  { id: "1", name: "Pain & comfort", slug: "pain-comfort", description: null },
  { id: "2", name: "New category", slug: "new-category", description: null },
];

test("shop categories include the current database categories", () => {
  assert.deepEqual(categoryOptions(categories), [
    { name: "Pain & comfort", slug: "pain-comfort" },
    { name: "New category", slug: "new-category" },
  ]);
});

test("shop uses a product's current category even for previously curated products", () => {
  const product = { id: "1", slug: "knee-support-patch", name: "Knee patch", category: categories[1] };
  assert.equal(filterProducts([product], "new-category", "", "", categories).length, 1);
  assert.equal(filterProducts([product], "pain-comfort", "", "", categories).length, 0);
});
