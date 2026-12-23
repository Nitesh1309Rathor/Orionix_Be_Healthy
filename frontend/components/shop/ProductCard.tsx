import Link from "next/link";
import { Sparkles } from "lucide-react";
import { ProductPrice } from "@/components/shop/ProductPrice";
import type { Product } from "@/lib/types";

export function ProductCard({ product }: { product: Product }) {
  return (
    <Link
      href={`/shop/${encodeURIComponent(product.slug)}`}
      className="product-card"
    >
      <div className="product-image">
        {product.images[0] ? (
          <img
            src={product.images[0].url}
            alt={product.images[0].altText || product.name}
          />
        ) : (
          <div className="product-placeholder">
            <Sparkles size={28} strokeWidth={1.2} />
            <span>ORIONIX</span>
          </div>
        )}
      </div>
      <div className="product-card-content">
        <h3>{product.name}</h3>
        {product.description && (
          <p className="product-card-description">{product.description}</p>
        )}
        {product.packDetails && (
          <p className="product-card-pack">{product.packDetails}</p>
        )}
        <div className="product-card-bottom">
          <ProductPrice
            pricePaise={product.pricePaise}
            compareAtPaise={product.compareAtPaise}
          />
          {product.stock < 1 && (
            <span className="product-stock">Out of stock</span>
          )}
        </div>
      </div>
    </Link>
  );
}
