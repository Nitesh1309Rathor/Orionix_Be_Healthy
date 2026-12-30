"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  PackageCheck,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { ProductPrice } from "@/components/shop/ProductPrice";
import { ProductCard } from "@/components/shop/ProductCard";
import { api, ApiError } from "@/lib/api";
import type { Product } from "@/lib/types";
import { useAuth } from "@/components/auth/AuthProvider";

export function ProductDetail() {
  const { user, loading: authLoading, error: authError } = useAuth();
  const params = useParams<{ slug: string }>();
  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [imageIndex, setImageIndex] = useState(0);
  const [message, setMessage] = useState("Loading product...");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [inBag, setInBag] = useState(false);
  const bagRevision = useRef(0);

  useEffect(() => {
    let active = true;
    setProduct(null);
    setRelated([]);
    setImageIndex(0);
    setNotice("");
    setInBag(false);
    setMessage("Loading product...");

    api
      .product(params.slug)
      .then((data) => {
        if (!active) return;
        setProduct(data);
        const revision = bagRevision.current;
        void api.cart().then((cart) => { if (active && bagRevision.current === revision) setInBag(cart.items.some((item) => item.product.id === data.id)); }).catch(() => {});
        setMessage("");
        void loadRelated(data);
      })
      .catch(() => {
        if (active) setMessage("This product is unavailable right now.");
      });

    async function loadRelated(current: Product) {
      const queries = [];
      if (current.category) {
        queries.push(new URLSearchParams({ category: current.category.slug, limit: "5" }).toString());
      }
      queries.push(new URLSearchParams({ limit: "8" }).toString());
      const results = await Promise.allSettled(queries.map((query) => api.products(`?${query}`)));
      if (!active) return;
      const suggestions = new Map<string, Product>();
      for (const result of results) {
        if (result.status !== "fulfilled") continue;
        for (const item of result.value.products) {
          if (item.id !== current.id && !suggestions.has(item.id)) suggestions.set(item.id, item);
        }
      }
      setRelated([...suggestions.values()].slice(0, 4));
    }

    return () => {
      active = false;
    };
  }, [params.slug]);

  useEffect(() => {
    let active = true;
    let inFlight = false;
    async function refreshProduct() {
      if (inFlight || document.hidden) return;
      inFlight = true;
      try {
        const updated = await api.product(params.slug);
        if (active) { setProduct(updated); setMessage(""); }
      } catch (error) {
        if (active && error instanceof ApiError && error.status === 404) {
          setProduct(null);
          setMessage("This product is unavailable right now.");
        }
      } finally { inFlight = false; }
    }
    const timer = window.setInterval(() => void refreshProduct(), 20000);
    const onVisibility = () => { if (!document.hidden) void refreshProduct(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisibility); };
  }, [params.slug]);

  async function add() {
    if (!product) return;
    bagRevision.current += 1;
    setPending(true);
    setNotice("");
    try {
      await api.addToCart(product.id, 1);
      setInBag(true);
      setNotice("Added to your bag.");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Could not add to bag.",
      );
    } finally {
      setPending(false);
    }
  }

  if (message || !product) {
    return (
      <main className="container page-state">
        <Link href="/shop" className="section-link">
          <ArrowLeft size={16} /> Back to shop
        </Link>
        <div className="empty-panel" role="status">
          {message}
        </div>
      </main>
    );
  }

  const image = product.images[imageIndex] ?? product.images[0];
  const usageLines =
    product.usage
      ?.split("\n")
      .map((line) => line.trim())
      .filter(Boolean) ?? [];
  const usageSteps = usageLines.filter(
    (line) => !line.startsWith("Wear time:"),
  );
  const wearTime = usageLines.find((line) => line.startsWith("Wear time:"));
  const details = [
    { label: "Ingredients / material", value: product.ingredients },
    { label: "In the pack", value: product.packDetails },
    { label: "Brand", value: product.brand },
    { label: "Country of origin", value: product.countryOfOrigin },
  ].filter((detail) => detail.value);

  return (
    <main className="container detail-page">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link>
        <span>/</span>
        <Link href="/shop">Shop</Link>
        {product.category && (
          <>
            <span>/</span>
            <Link
              href={`/shop?category=${encodeURIComponent(product.category.slug)}`}
            >
              {product.category.name}
            </Link>
          </>
        )}
      </nav>

      <div className="detail-grid">
        <div className="detail-gallery">
          <div className="detail-image">
            {image ? (
              <img src={image.url} alt={image.altText || product.name} />
            ) : (
              <div className="product-placeholder">
                <Sparkles size={42} strokeWidth={1} />
                <span>ORIONIX</span>
              </div>
            )}
          </div>
          {product.images.length > 1 && (
            <div className="detail-thumbnails" aria-label="Product images">
              {product.images.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  className={
                    index === imageIndex
                      ? "detail-thumbnail active"
                      : "detail-thumbnail"
                  }
                  aria-label={`View image ${index + 1}`}
                  aria-pressed={index === imageIndex}
                  onClick={() => setImageIndex(index)}
                >
                  <img src={item.url} alt={item.altText || ""} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="detail-copy">
          <h1>{product.name}</h1>
          {product.description && (
            <p className="detail-description">{product.description}</p>
          )}
          <div className="detail-price">
            <ProductPrice
              pricePaise={product.pricePaise}
              compareAtPaise={product.compareAtPaise}
            />
          </div>
          {product.packDetails && (
            <p className="detail-pack">
              Pack size: <strong>{product.packDetails}</strong>
            </p>
          )}

          {user?.role === "ADMIN" ? <Link href="/admin" className={buttonVariants({ variant: "outline", size: "lg" })}>Manage products</Link> : !authLoading && !authError && <div className="detail-actions">
            {inBag ? <Link href="/cart" className={`${buttonVariants({ size: "lg" })} detail-bag-added`}><Check size={17} /> View my bag</Link> : <Button
              size="lg"
              onClick={add}
              disabled={pending || product.stock < 1}
            >
              <ShoppingBag size={17} />{" "}
              {pending
                ? "Adding..."
                : product.stock < 1
                  ? "Out of stock"
                  : "Add to bag"}
            </Button>}
            <Link
              href={`/checkout?buyNow=${encodeURIComponent(product.slug)}`}
              onClick={() => { sessionStorage.setItem("orionix:buy-now", product.slug); }}
              aria-disabled={product.stock < 1}
              tabIndex={product.stock < 1 ? -1 : undefined}
              className={`${buttonVariants({ variant: "outline", size: "lg" })} ${product.stock < 1 ? "detail-buy-disabled" : ""}`}
            >
              Buy now <ArrowRight size={16} />
            </Link>
          </div>}
          {notice && (
            <p className="notice" role="status">
              {notice}{" "}
              {notice === "Added to your bag." && (
                <Link href="/cart">View bag</Link>
              )}
            </p>
          )}

          <div className="detail-service-strip">
            <span>
              <Check size={17} />{" "}
              {product.stock > 0 ? "In stock" : "Out of stock"}
            </span>
            <span>
              <PackageCheck size={17} /> Check details before use
            </span>
          </div>

          {product.features?.length > 0 && (
            <section className="detail-section">
              <h2>What you get</h2>
              <ul className="feature-list">
                {product.features.map((feature) => (
                  <li key={feature}>
                    <Check size={16} />
                    {feature}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {product.goodFor?.length > 0 && (
            <section className="detail-section">
              <h2>Good for</h2>
              <ul className="good-for-list">
                {product.goodFor.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          )}
          {usageLines.length > 0 && (
            <section className="detail-section">
              <h2>How to use</h2>
              {usageSteps.length > 1 ? (
                <ol className="usage-list">
                  {usageSteps.map((step, index) => (
                    <li key={`${index}-${step}`}>
                      <span>{index + 1}</span>
                      {step}
                    </li>
                  ))}
                </ol>
              ) : (
                <p>{usageSteps[0]}</p>
              )}
              {wearTime && <p className="usage-note">{wearTime}</p>}
            </section>
          )}
          {details.length > 0 && (
            <dl className="detail-specs">
              {details.map((detail) => (
                <div key={detail.label}>
                  <dt>{detail.label}</dt>
                  <dd>{detail.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="detail-note">
            {product.safetyNote ||
              "Please read the product packaging and follow the directions before use."}
          </p>
        </div>
      </div>

      {related.length > 0 && (
        <section className="related-section">
          <div className="section-heading">
            <div>
              <h2>You may also like</h2>
              <p>Explore more products from the Orionix collection.</p>
            </div>
            <Link href="/shop" className="section-link related-shop-link">
              Shop all <ArrowRight size={16} />
            </Link>
          </div>
          <div className="product-grid related-grid">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
