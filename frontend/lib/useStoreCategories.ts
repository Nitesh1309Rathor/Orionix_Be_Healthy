"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { storefrontCategories } from "@/lib/storefront-config";
import type { Category } from "@/lib/types";

export function useStoreCategories() {
  const [categories, setCategories] = useState<Category[] | null>(null);
  useEffect(() => {
    let active = true;
    function loadCategories() {
      api.categories().then((items) => { if (active) setCategories(items); }).catch(() => {});
    }
    loadCategories();
    window.addEventListener("orionix:categories-changed", loadCategories);
    return () => {
      active = false;
      window.removeEventListener("orionix:categories-changed", loadCategories);
    };
  }, []);
  if (!categories) return storefrontCategories;
  const normalize = (name: string) => name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
  return categories.map((category) => {
    const display = storefrontCategories.find((item) => item.slug === category.slug || normalize(item.name) === normalize(category.name));
    return { name: category.name, slug: category.slug, description: category.description || display?.description || "Explore our products.", images: display?.images ?? [] };
  });
}
