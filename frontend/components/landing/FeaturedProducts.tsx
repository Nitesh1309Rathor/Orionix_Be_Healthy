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

  function scrollProducts(direction: number) {
    const track = trackRef.current;
    if (!track) return;
    const card = track.querySelector<HTMLElement>(".range-card");
    track.scrollBy({ left: direction * ((card?.offsetWidth ?? track.clientWidth) + 20), behavior: "smooth" });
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
        <div className="range-track" ref={trackRef} role="region" aria-label="The product range" tabIndex={0}>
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
