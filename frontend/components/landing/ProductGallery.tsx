"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Pause, Play } from "lucide-react";
import { getAllProducts } from "@/lib/api";
import { galleryOrder } from "@/lib/storefront-config";
import type { Product } from "@/lib/types";

export function ProductGallery() {
  const [products, setProducts] = useState<Product[]>([]);
  const [paused, setPaused] = useState(false);
  const [status, setStatus] = useState("Loading gallery...");

  useEffect(() => {
    let active = true;
    getAllProducts().then((items) => {
      if (!active) return;
      const ordered = galleryOrder.flatMap((slug) => {
        const product = items.find((item) => item.slug === slug && item.images.length > 1);
        return product ? [product] : [];
      });
      setProducts(ordered);
      setStatus(ordered.length ? "" : "Gallery images are coming soon.");
    }).catch(() => {
      if (active) setStatus("Gallery images are temporarily unavailable.");
    });
    return () => { active = false; };
  }, []);

  const midpoint = Math.ceil(products.length / 2);
  const rows = [products.slice(0, midpoint), products.slice(midpoint)];

  return (
    <section className={`section product-gallery${paused ? " is-paused" : ""}`}>
      <div className="container gallery-heading">
        <div>
          <h2>Gallery</h2>
          <p>Take a closer look. Select a photo to explore the product.</p>
        </div>
        <div className="gallery-actions">
          {rows.some((row) => row.length >= 4) && <button className="gallery-pause" type="button" onClick={() => setPaused((value) => !value)} aria-label={paused ? "Play gallery animation" : "Pause gallery animation"}>{paused ? <Play size={16} /> : <Pause size={16} />}<span>{paused ? "Play" : "Pause"}</span></button>}
          <Link className="gallery-shop-link" href="/shop">Shop all products</Link>
        </div>
      </div>
      {status ? <div className="container gallery-status" role="status">{status}</div> : (
        <div className="container gallery-rows">
          {rows.filter((row) => row.length > 0).map((row, index) => (
            <div className={`gallery-viewport${row.length < 4 ? " gallery-viewport-static" : ""}`} key={index} tabIndex={0} role="region" aria-label={`Product gallery row ${index + 1}`}>
              <div className={`gallery-track${index === 1 ? " gallery-track-reverse" : ""}`}>
                {[0, 1].map((copy) => (
                  <div className="gallery-group" aria-hidden={copy === 1 ? true : undefined} key={copy}>
                    {row.map((product) => (
                      <Link key={product.id} className="gallery-item" href={`/shop/${encodeURIComponent(product.slug)}`} tabIndex={copy === 1 ? -1 : undefined} aria-label={`View ${product.name}`}>
                        <img src={product.images[1].url} alt={product.images[1].altText || product.name} loading="lazy" />
                        <span>{product.name}</span>
                      </Link>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
