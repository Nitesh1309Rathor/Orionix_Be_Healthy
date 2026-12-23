import Link from "next/link";
import { ChevronRight, Package } from "lucide-react";
import { formatPrice } from "@/lib/api";
import type { Order } from "@/lib/types";
import { displayStatus, statusLabels } from "@/components/orders/OrderTimeline";

export function OrderSummary({ order }: { order: Order }) {
  const first = order.items[0];
  const additional = order.items.length - 1;
  const image = first?.product?.images[0]?.url;
  return <Link className="order-summary-card" href={`/orders/${encodeURIComponent(order.orderNumber)}`}>
    <div className="order-summary-image">{image ? <img src={image} alt="" loading="lazy" /> : <Package size={24} aria-hidden="true" />}</div>
    <div className="order-summary-product"><strong>{first?.productName || "Order"}</strong><span>{additional > 0 ? `+ ${additional} more ${additional === 1 ? "product" : "products"}` : first ? `Quantity: ${first.quantity}` : ""}</span><small>Ordered {new Date(order.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}</small></div>
    <div className="order-summary-total"><span>Total</span><strong>{formatPrice(order.totalPaise)}</strong></div>
    <div className="order-summary-status"><strong className={`order-stage-${displayStatus(order.status).toLowerCase()}`}><span />{statusLabels[order.status]}</strong><small>View order details</small></div>
    <ChevronRight className="order-summary-arrow" size={18} aria-hidden="true" />
  </Link>;
}
