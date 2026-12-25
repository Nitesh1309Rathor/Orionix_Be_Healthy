"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Search, X } from "lucide-react";
import { api, getAllProducts } from "@/lib/api";
import { categoryOptions, concerns, filterProducts } from "@/lib/catalogue-filters";
import type { Category, Product } from "@/lib/types";
import { ProductCard } from "@/components/shop/ProductCard";
import { useAuth } from "@/components/auth/AuthProvider";

export function ShopPage() {
  const { mergeError, retryMerge } = useAuth();
  const [mergeMessage, setMergeMessage] = useState("");
  const [merging, setMerging] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("featured");
  const [status, setStatus] = useState("Loading products...");
  const category = searchParams.get("category") || "";
  const concern = searchParams.get("concern") || "";
  const options = categoryOptions(categories);
  const allSelected = !category && !concern;
  const visibleProducts = filterProducts(products, category, concern, search, categories);
  if (sort === "price-low") visibleProducts.sort((a, b) => a.pricePaise - b.pricePaise);
  if (sort === "price-high") visibleProducts.sort((a, b) => b.pricePaise - a.pricePaise);
  if (sort === "name") visibleProducts.sort((a, b) => a.name.localeCompare(b.name));

  useEffect(() => {
    let active = true;
    let inFlight = false;
    async function loadProducts(initial = false) {
      if (inFlight || (!initial && document.hidden)) return;
      inFlight = true;
      try {
        const data = await getAllProducts();
        if (active) { setProducts(data); setStatus(""); }
      } catch {
        if (active && initial) setStatus("Products are temporarily unavailable. Please try again later.");
      } finally { inFlight = false; }
    }
    api.categories().then((data) => { if (active) setCategories(data); }).catch(() => {});
    void loadProducts(true);
    const timer = window.setInterval(() => void loadProducts(), 20000);
    const onVisibility = () => { if (!document.hidden) void loadProducts(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisibility); };
  }, []);

  function setFilter(key: "category" | "concern", value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) {
      params.set(key, value);
      params.delete(key === "category" ? "concern" : "category");
    } else {
      params.delete(key);
      if (key === "category") params.delete("concern");
    }
    const query = params.toString();
    router.replace(query ? `/shop?${query}` : "/shop", { scroll: false });
  }

  return (
    <main className="shop-main container">
      <Link className="order-back-link" href="/"><ArrowLeft size={16} /> Back to home</Link>
      {mergeError && <div role="alert" className="auth-message auth-message-error">
        Your guest bag could not be merged. <button type="button" disabled={merging} onClick={async () => {
          setMerging(true); setMergeMessage("");
          try { await retryMerge(); }
          catch { setMergeMessage("Could not merge your bag. Please try again."); }
          finally { setMerging(false); }
        }}>{merging ? "Trying..." : "Retry"}</button> {mergeMessage}
      </div>}
      <div className="shop-heading">
        <div>
          <h1>{options.find((item) => item.slug === category)?.name || concerns.find((item) => item.slug === concern)?.label || "All products"}</h1>
          <p>Every Orionix product, with its pack size and price.</p>
        </div>
      </div>
      <div className="shop-toolbar">
        <div className="filter-chips" role="group" aria-label="Product categories">
          <button type="button" className={allSelected ? "chip active" : "chip"} aria-pressed={allSelected} onClick={() => setFilter("category", "")}>All</button>
          {options.map((item) => (
            <button key={item.slug} type="button" className={category === item.slug ? "chip active" : "chip"} aria-pressed={category === item.slug} onClick={() => setFilter("category", item.slug)}>{item.name}</button>
          ))}
        </div>
        <div className="filter-chips concern-filters" role="group" aria-label="Shop by concern">
          {concerns.map((item) => (
            <button key={item.slug} type="button" className={concern === item.slug ? "chip active" : "chip"} aria-pressed={concern === item.slug} onClick={() => setFilter("concern", concern === item.slug ? "" : item.slug)}>{item.label}</button>
          ))}
        </div>
        <div className="search-box">
          <Search size={17} aria-hidden="true" />
          <input type="search" aria-label="Search products" placeholder="Search products" value={search} onChange={(event) => setSearch(event.target.value)} />
          {search && <button type="button" aria-label="Clear search" onClick={() => setSearch("")}><X size={17} /></button>}
        </div>
      </div>
      {!status && (
        <div className="shop-results-bar">
          <p className="result-count" role="status" aria-live="polite">{visibleProducts.length} {visibleProducts.length === 1 ? "product" : "products"}</p>
          <label className="shop-sort">
            <span>Sort by</span>
            <select value={sort} onChange={(event) => setSort(event.target.value)}>
              <option value="featured">Featured</option>
              <option value="price-low">Price: low to high</option>
              <option value="price-high">Price: high to low</option>
              <option value="name">Name: A to Z</option>
            </select>
          </label>
        </div>
      )}
      {status ? <div className="empty-panel" role="status">{status}</div> : visibleProducts.length ? (
        <div className="product-grid">{visibleProducts.map((product) => <ProductCard key={product.id} product={product} />)}</div>
      ) : (
        <div className="empty-panel shop-no-results" role="status">
          <p>No products found. Try another search or filter.</p>
          <button type="button" onClick={() => { setSearch(""); setSort("featured"); router.replace("/shop", { scroll: false }); }}>Clear filters</button>
        </div>
      )}
    </main>
  );
}
