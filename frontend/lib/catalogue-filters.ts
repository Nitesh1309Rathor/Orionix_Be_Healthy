import type { Category, Product } from "@/lib/types";

import { storefrontCategories, concerns } from "@/lib/storefront-config";

export { concerns } from "@/lib/storefront-config";

const referenceCategories = storefrontCategories.map((category) => ({
  name: category.name,
  fallbackSlug: category.slug,
}));

export function categoryOptions(categories: Category[]) {
  if (categories.length) return categories.map((category) => ({ name: category.name, slug: category.slug }));
  return referenceCategories.map((option) => ({ name: option.name, slug: option.fallbackSlug }));
}

export function filterProducts(products: Product[], category: string, concern: string, search: string, _categories: Category[] = []) {
  const terms = concerns.find((item) => item.slug === concern)?.terms;
  const query = search.trim().toLowerCase();

  return products.filter((product) => {
    const name = `${product.name} ${product.slug}`.toLowerCase();
    const categoryMatches = !category || product.category?.slug === category;
    return categoryMatches &&
      (!concern || (terms?.some((term) => name.includes(term)) ?? false)) &&
      (!query || name.includes(query));
  });
}
