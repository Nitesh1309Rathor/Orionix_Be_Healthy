"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Category } from "@/lib/types";

function normalizeName(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function useCategoryHref() {
  const [categories, setCategories] = useState<Category[]>([]);

  useEffect(() => {
    api
      .categories()
      .then(setCategories)
      .catch(() => {});
  }, []);

  return (name: string, fallbackSlug: string) => {
    const category = categories.find(
      (item) => normalizeName(item.name) === normalizeName(name),
    );
    const slug = category?.slug ?? fallbackSlug;
    return `/shop?category=${encodeURIComponent(slug)}`;
  };
}
