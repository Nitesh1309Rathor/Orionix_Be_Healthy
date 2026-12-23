"use client";

import Link from "next/link";
import { useStoreCategories } from "@/lib/useStoreCategories";
import { useAuth } from "@/components/auth/AuthProvider";

export function Footer() {
  const categories = useStoreCategories();
  const { user, loading } = useAuth();

  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div className="footer-brand">
          <Link href="/" aria-label="Orionix home">
            <img src="/reference/orionix-wordmark.svg" alt="Orionix" />
          </Link>
          <p>
            Stick-on patches and everyday personal care, made for daily life.
          </p>
        </div>
        <div className="footer-links">
          <h2>Shop</h2>
          <Link href="/shop">All products</Link>
          {categories.map((category) => (
            <Link key={category.slug} href={`/shop?category=${encodeURIComponent(category.slug)}`}>
              {category.name}
            </Link>
          ))}
        </div>
        <div className="footer-links">
          <h2>Explore</h2>
          <Link href="/#categories">Shop by category</Link>
          <Link href="/#questions">Questions</Link>
          {!loading && user?.role !== "ADMIN" && <Link href="/cart">Your bag</Link>}
        </div>
        <div className="footer-links">
          <h2>Information</h2>
          <Link href="/about">About us</Link>
          <Link href="/privacy-policy">Privacy policy</Link>
          <Link href="/return-policy">Return policy</Link>
          <Link href="/shipping-policy">Shipping policy</Link>
          <Link href="/terms">Terms of service</Link>
        </div>
      </div>
      <div className="container footer-bottom">
        Â© {new Date().getFullYear()} Orionix. All rights reserved.
      </div>
    </footer>
  );
}
