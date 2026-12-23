import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import prisma from "../src/lib/prisma.js";

type CatalogueProduct = {
  slug: string;
  name: string;
  category: string;
  pricePaise: number;
  compareAtPaise: number;
  packDetails: string;
  description: string;
  features: string[];
  goodFor: string[];
  usage: string;
  ingredients: string;
  brand: string;
  countryOfOrigin: string;
  safetyNote: string;
  images: { url: string; altText: string; position: number }[];
};

const directory = dirname(fileURLToPath(import.meta.url));
const catalogue = JSON.parse(
  readFileSync(resolve(directory, "catalogue.json"), "utf8"),
) as CatalogueProduct[];
const frontendPublic = resolve(directory, "../../frontend/public");
const categorySlugs: Record<string, string> = {
  "Pain & comfort": "pain-and-comfort",
  Skincare: "skincare",
  "Nasal & sleep": "nasal-and-sleep",
  "Body & wardrobe": "body-and-wardrobe",
};

function normalized(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function validateCatalogue() {
  const slugs = new Set<string>();
  for (const product of catalogue) {
    if (slugs.has(product.slug))
      throw new Error(`Duplicate product slug: ${product.slug}`);
    slugs.add(product.slug);
    if (!categorySlugs[product.category] || product.images.length === 0)
      throw new Error(`Incomplete product: ${product.slug}`);
    if (product.pricePaise <= 0 || product.compareAtPaise < product.pricePaise)
      throw new Error(`Invalid price: ${product.slug}`);
    for (const image of product.images) {
      if (
        !image.url.startsWith(`/products/${product.slug}/`) ||
        image.url.includes("..")
      )
        throw new Error(`Invalid image path: ${product.slug}`);
      if (!existsSync(resolve(frontendPublic, `.${image.url}`)))
        throw new Error(`Missing product image: ${image.url}`);
    }
  }
  if (catalogue.length !== 14)
    throw new Error("Expected 14 catalogue products");
}

async function main() {
  validateCatalogue();
  if (process.argv.includes("--dry-run")) {
    console.log(
      `Validated ${catalogue.length} products and their images. No database changes made.`,
    );
    return;
  }

  const setStockFive = process.argv.includes("--set-stock-five");
  const fixCategories = process.argv.includes("--fix-categories");

  const result = await prisma.$transaction(
    async (tx) => {
      const existingCategories = await tx.category.findMany();
      const categoryIds = new Map<string, bigint>();

      for (const [name, slug] of Object.entries(categorySlugs)) {
        const matches = existingCategories.filter(
          (category) =>
            normalized(category.name) === normalized(name) ||
            category.slug === slug,
        );
        if (matches.length > 1)
          throw new Error(
            `Multiple categories match ${name}; resolve them before importing.`,
          );
        const category =
          matches[0] ?? (await tx.category.create({ data: { name, slug } }));
        categoryIds.set(name, category.id);
      }

      let created = 0;
      let updated = 0;
      const skipped: string[] = [];
      for (const product of catalogue) {
        const existing = await tx.product.findUnique({
          where: { slug: product.slug },
        });
        const { category, images, ...details } = product;
        const categoryId = categoryIds.get(category);
        if (!categoryId) throw new Error(`Missing category: ${category}`);
        if (existing) {
          if (setStockFive || fixCategories) {
            await tx.product.update({
              where: { slug: product.slug },
              data: setStockFive ? { stock: 5, categoryId, isActive: true } : { categoryId },
            });
            updated++;
          } else {
            skipped.push(product.slug);
          }
          continue;
        }
        await tx.product.create({
          data: {
            ...details,
            categoryId,
            stock: setStockFive ? 5 : 0,
            isActive: true,
            images: { create: images },
          },
        });
        created++;
      }
      return { created, updated, skipped };
    },
    { timeout: 30000 },
  );

  console.log(`Created ${result.created} products with stock ${setStockFive ? 5 : 0}.`);
  if (setStockFive)
    console.log(`Updated ${result.updated} existing products to stock 5 and assigned their catalogue categories.`);
  else if (fixCategories)
    console.log(`Corrected categories for ${result.updated} existing products without changing their stock.`);
  if (result.skipped.length)
    console.log(
      `Skipped existing products without changing them: ${result.skipped.join(", ")}`,
    );
}

main()
  .catch((error) => {
    console.error(
      "Catalogue import failed:",
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
