import { BadgeCheck, Check, Sparkles, Tag } from "lucide-react";
import { formatPrice } from "@/lib/api";
import type { Cart } from "@/lib/types";

export function productSavings(items: Cart["items"]) {
  return items.reduce((total, item) => total + Math.max(0, (item.product.compareAtPaise ?? item.product.pricePaise) - item.product.pricePaise) * item.quantity, 0);
}

export function AppliedOffer({ savings }: { savings: number }) {
  if (savings <= 0) return null;
  return <section className="applied-offer" aria-label="Applied product offers">
    <div className="applied-offer-savings"><span className="applied-offer-check"><Check size={16} aria-hidden="true" /></span><span>Lovely choice! You save <strong>{formatPrice(savings)}</strong> on your bag</span><Sparkles className="applied-offer-sparkle" size={20} aria-hidden="true" /></div>
    <div className="applied-offer-card">
      <div className="applied-offer-title"><span className="applied-offer-icon"><Tag size={19} aria-hidden="true" /></span><div><h2>Your offers</h2><p>Good things are already included in your price.</p></div></div>
      <div className="applied-offer-ticket"><div className="applied-offer-ticket-copy"><span className="applied-offer-eyebrow"><Sparkles size={13} aria-hidden="true" /> YOUR SAVINGS</span><strong>{formatPrice(savings)} saved</strong><p>Product savings compared with the original prices shown for eligible items.</p></div><div className="applied-offer-ticket-footer"><span>PRODUCT OFFER</span><span className="applied-offer-badge"><BadgeCheck size={16} aria-hidden="true" /> Applied</span></div></div>
    </div>
  </section>;
}
