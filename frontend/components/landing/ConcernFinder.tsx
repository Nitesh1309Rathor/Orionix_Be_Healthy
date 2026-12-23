"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Pause, Play } from "lucide-react";
import { getAllProducts } from "@/lib/api";
import { concerns, filterProducts } from "@/lib/catalogue-filters";
import type { Product } from "@/lib/types";
import { ProductPrice } from "@/components/shop/ProductPrice";
import { buttonVariants } from "@/components/ui/button";

export function ConcernFinder() {
  const [products, setProducts] = useState<Product[]>([]);
  const [selected, setSelected] = useState(0);
  const [variant, setVariant] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [paused, setPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(true);

  useEffect(() => {
    let active = true;
    getAllProducts()
      .then((items) => {
        if (!active) return;
        setProducts(items);
        setVariant(Math.random());
        const available = concerns.map((concern, index) =>
          filterProducts(items, "", concern.slug, "").length ? index : -1,
        ).filter((index) => index !== -1);
        if (available.length) setSelected(available[Math.floor(Math.random() * available.length)]);
      })
      .catch(() => { if (active) setError(true); })
      .finally(() => { if (active) setLoading(false); });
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
    if (paused || interacting || reducedMotion) return;
    const available = concerns.map((concern, index) =>
      filterProducts(products, "", concern.slug, "").length ? index : -1,
    ).filter((index) => index !== -1);
    if (available.length < 2) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setVariant(Math.random());
      setSelected((current) => {
        const choices = available.filter((index) => index !== current);
        return choices[Math.floor(Math.random() * choices.length)];
      });
    }, 7000);
    return () => window.clearInterval(timer);
  }, [products, paused, interacting, reducedMotion]);

  const matches = filterProducts(products, "", concerns[selected].slug, "");
  const product = matches[Math.floor(variant * matches.length)];

  function selectConcern(index: number) {
    setSelected(index);
    setVariant(Math.random());
    setPaused(true);
  }

  return (
    <section className="section container concern-section" onMouseEnter={() => setInteracting(true)} onMouseLeave={() => setInteracting(false)} onFocus={() => setInteracting(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setInteracting(false); }}>
      <div className="section-heading">
        <div>
          <h2>What do you need help with?</h2>
          <p>Pick one and see a product for it.</p>
        </div>
        {!reducedMotion && products.length > 0 && (
          <button className="concern-motion-control" type="button" onClick={() => setPaused((value) => !value)} aria-label={paused ? "Play product rotation" : "Pause product rotation"}>
            {paused ? <Play size={16} /> : <Pause size={16} />}
            <span>{paused ? "Play" : "Pause"}</span>
          </button>
        )}
      </div>
      <div className="concern-tabs" role="group" aria-label="Choose a concern">
        {concerns.map((concern, index) => (
          <button key={concern.slug} type="button" aria-pressed={selected === index} className={selected === index ? "chip active" : "chip"} onClick={() => selectConcern(index)}>{concern.label}</button>
        ))}
      </div>
      <div className="concern-panel" aria-live={paused || reducedMotion ? "polite" : "off"}>
        {loading ? <p>Loading products...</p> : error ? <p>Products are temporarily unavailable.</p> : product ? (
          <div className="concern-product" key={product.id}>
            <div className="concern-image">
              {product.images[0] && <img src={product.images[0].url} alt={product.images[0].altText || product.name} />}
            </div>
            <div className="concern-copy">
              <h3>{product.name}</h3>
              {product.description && <p>{product.description}</p>}
              {product.features?.length > 0 && <ul>{product.features.slice(0, 3).map((feature) => <li key={feature}><Check size={18} aria-hidden="true" />{feature}</li>)}</ul>}
              <div className="concern-pricing"><ProductPrice pricePaise={product.pricePaise} compareAtPaise={product.compareAtPaise} />{product.packDetails && <span>{product.packDetails}</span>}</div>
              <Link href={`/shop/${encodeURIComponent(product.slug)}`} className={buttonVariants()}>View product <ArrowRight size={16} /></Link>
            </div>
          </div>
        ) : <p>No matching product is available right now. <Link href="/shop">Browse all products</Link>.</p>}
      </div>
    </section>
  );
}
