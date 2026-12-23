"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useStoreCategories } from "@/lib/useStoreCategories";

export function Categories() {
  const categories = useStoreCategories();

  return (
    <div className="category-grid">
      {categories.map((category, index) => (
        <Link
          key={category.slug}
          href={`/shop?category=${encodeURIComponent(category.slug)}`}
          className={`category-card category-${index}`}
        >
          <div className="category-content">
            <h3>{category.name}</h3>
            <p>{category.description}</p>
          </div>
          <span className="circle-arrow">
            <ArrowUpRight size={18} />
          </span>
          <div className="category-images" aria-hidden="true">
            {category.images.map((image) => (
              <img key={image} src={`/reference/${image}`} alt="" />
            ))}
          </div>
        </Link>
      ))}
    </div>
  );
}
