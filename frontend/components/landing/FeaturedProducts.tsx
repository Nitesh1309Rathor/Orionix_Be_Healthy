"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react";
import { formatPrice, getAllProducts } from "@/lib/api";
import { catalogueNames } from "@/lib/storefront-config";
import type { Product } from "@/lib/types";

export function FeaturedProducts() {
  const [products, setProducts] = useState<Product[]>([]);
  const [message, setMessage] = useState("Loading products...");
  const trackRef = useRef<HTMLDivElement>(null);
  const [interacting, setInteracting] = useState(false);
  const [visible, setVisible] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(true);

  useEffect(() => {
    let active = true;
    getAllProducts()
      .then((items) => {
        if (!active) return;
        const order = Object.keys(catalogueNames);
        const rank = (product: Product) => {
          const index = order.indexOf(product.slug);
          return index === -1 ? order.length : index;
        };
        setProducts([...items].sort((a, b) => rank(a) - rank(b)));
        setMessage(items.length ? "" : "Our collection is coming soon.");
      })
      .catch(() => {
        if (active) setMessage("Products are temporarily unavailable.");
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.25 });
    observer.observe(track);
    return () => observer.disconnect();
  }, [products.length]);

  useEffect(() => {
    if (!visible || interacting || reducedMotion || products.length < 2) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      const track = trackRef.current;
      if (!track || track.scrollWidth <= track.clientWidth + 1) return;
      if (track.scrollLeft + track.clientWidth >= track.scrollWidth - 2) {
        track.scrollTo({ left: 0, behavior: "instant" });
      } else {
        scrollProducts(1);
      }
    }, 6000);
    return () => window.clearInterval(timer);
  }, [visible, interacting, reducedMotion, products.length]);

  function scrollProducts(direction: number) {
    const track = trackRef.current;
    if (!track) return;
    const cards = Array.from(track.querySelectorAll<HTMLElement>(".range-card"));
    if (!cards.length) return;
    const start = cards[0].getBoundingClientRect().left;
    const positions = cards.map((card) => card.getBoundingClientRect().left - start);
    const current = positions.reduce((best, position, index) =>
      Math.abs(position - track.scrollLeft) < Math.abs(positions[best] - track.scrollLeft) ? index : best, 0);
    const next = Math.max(0, Math.min(cards.length - 1, current + direction));
    track.scrollTo({ left: positions[next], behavior: reducedMotion ? "instant" : "smooth" });
  }

  const lowestPrice = products.length ? Math.min(...products.map((product) => product.pricePaise)) : 0;

  return (
    <>
      <div className="section-heading range-heading">
        <div>
          <h2>The range</h2>
          <p>{products.length ? `All ${products.length} products, from ${formatPrice(lowestPrice)}. Swipe or use the arrows.` : "Explore products for everyday personal care."}</p>
        </div>
        <div className="range-controls" aria-label="Product carousel controls">
          <button type="button" aria-label="Previous products" onClick={() => scrollProducts(-1)} disabled={!products.length}><ArrowLeft size={20} /></button>
          <button type="button" aria-label="Next products" onClick={() => scrollProducts(1)} disabled={!products.length}><ArrowRight size={20} /></button>
        </div>
      </div>
      {message ? <div className="empty-panel" role="status">{message}</div> : (
        <div className="range-track" ref={trackRef} role="region" aria-label="The product range" tabIndex={0}
          onMouseEnter={() => setInteracting(true)} onMouseLeave={() => setInteracting(false)}
          onFocus={() => setInteracting(true)}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setInteracting(false); }}
          onTouchStart={() => setInteracting(true)} onTouchEnd={() => setInteracting(false)}
          onTouchCancel={() => setInteracting(false)}>
          {products.map((product) => (
            <Link className="range-card" href={`/shop/${encodeURIComponent(product.slug)}`} key={product.id}>
              <div className="range-image">
                {product.images[0] ? <img src={product.images[0].url} alt={product.images[0].altText || product.name} /> : <Sparkles size={28} />}
              </div>
              <div className="range-card-content">
                <h3>{catalogueNames[product.slug] || product.name}</h3>
                {product.description && <p>{product.description}</p>}
                <div className="range-price"><strong>{formatPrice(product.pricePaise)}</strong>{product.packDetails && <span>{product.packDetails}</span>}</div>
                {product.stock < 1 && <span className="product-stock">Out of stock</span>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
