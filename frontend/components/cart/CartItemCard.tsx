"use client";

import { useState } from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { formatPrice } from "@/lib/api";
import type { Cart } from "@/lib/types";

type CartItem = Cart["items"][number];

export function CartItemCard({ item, busy, onChange }: { item: CartItem; busy: boolean; onChange: (productId: string, quantity: number) => void }) {
  const [imageFailed, setImageFailed] = useState(false);
  const image = item.product.images?.[0];
  const original = item.product.compareAtPaise;
  const hasDiscount = original != null && original > item.product.pricePaise;
  const discount = hasDiscount ? Math.round(((original - item.product.pricePaise) / original) * 100) : 0;

  return (
    <article className="bag-item">
      <div className="bag-item-content">
        <Link className="bag-item-image" href={`/shop/${encodeURIComponent(item.product.slug)}`} aria-label={`View ${item.product.name}`}>
          {image && !imageFailed ? <img src={image.url} alt={image.altText || item.product.name} onError={() => setImageFailed(true)} /> : <ShoppingBag size={27} strokeWidth={1.2} aria-hidden="true" />}
        </Link>
        <div className="bag-item-details">
          <Link href={`/shop/${encodeURIComponent(item.product.slug)}`}><h3>{item.product.name}</h3></Link>
          {item.product.packDetails && <p className="bag-item-pack">{item.product.packDetails}</p>}
          <div className="bag-item-prices"><strong>{formatPrice(item.product.pricePaise)}</strong>{hasDiscount && <><del>{formatPrice(original)}</del><span>{discount}% off</span></>}<small>each</small></div>
          {!item.available && <p className="bag-item-unavailable" role="status">This item is unavailable in the requested quantity. Update your bag before ordering.</p>}
          <p className="bag-item-delivery">Free delivery</p>
        </div>
        <div className="bag-line-total"><span>Item total</span><strong>{formatPrice(item.lineTotalPaise)}</strong></div>
      </div>
      <div className="bag-item-actions">
        <div className="bag-quantity" aria-label={`Quantity for ${item.product.name}`}>
          <button type="button" aria-label={`Decrease ${item.product.name} quantity`} disabled={busy} onClick={() => onChange(item.product.id, item.quantity - 1)}><Minus size={15} /></button>
          <span aria-live="polite">{item.quantity}</span>
          <button type="button" aria-label={`Increase ${item.product.name} quantity`} disabled={busy || item.quantity >= Math.min(100, item.product.stock)} onClick={() => onChange(item.product.id, item.quantity + 1)}><Plus size={15} /></button>
        </div>
        <button className="bag-remove" type="button" disabled={busy} onClick={() => onChange(item.product.id, 0)}><Trash2 size={16} /> Remove <span className="sr-only">{item.product.name}</span></button>
      </div>
    </article>
  );
}
