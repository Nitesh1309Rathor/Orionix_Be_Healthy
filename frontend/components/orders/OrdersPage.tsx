"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Search } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { OrderSummary } from "@/components/orders/OrderSummary";
import { displayStatus, OrderTimeline, statusLabels } from "@/components/orders/OrderTimeline";
import { api, formatPrice } from "@/lib/api";
import type { Order } from "@/lib/types";
import { ResumePhonepe } from "@/components/checkout/ResumePhonepe";

const pageSize = 10;

export function OrdersPage({ detail = false }: { detail?: boolean }) {
  const { user, loading, error: authError, refresh } = useAuth();
  const params = useParams<{ orderNumber?: string }>();
  const [orders, setOrders] = useState<Order[]>([]);
  const [status, setStatus] = useState("Loading orders...");
  const [refreshError, setRefreshError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [limit, setLimit] = useState(pageSize);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const orderVersion = useRef(0);

  async function cancelOrder(order: Order) {
    if (!window.confirm("Cancel this order? This cannot be undone.")) return;
    setCancelling(true);
    orderVersion.current += 1;
    setCancelError("");
    try {
      const updated = await api.cancelOrder(order.orderNumber);
      setOrders((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (error) {
      setCancelError(error instanceof Error ? error.message : "Could not cancel this order.");
      try { setOrders([await api.order(order.orderNumber)]); } catch { /* Keep the current view and error. */ }
    } finally { setCancelling(false); }
  }

  useEffect(() => {
    if (!user || user.role !== "CUSTOMER") return;
    let active = true;
    let inFlight = false;
    async function loadOrders(initial = false) {
      if (inFlight || (!initial && document.hidden)) return;
      inFlight = true;
      const version = orderVersion.current;
      try {
        const items = detail && params.orderNumber ? [await api.order(params.orderNumber)] : await api.orders();
        if (active && version === orderVersion.current) { setOrders(items); setStatus(""); setRefreshError(""); }
      } catch (error) {
        if (active && initial) setStatus(error instanceof Error ? error.message : "Could not load orders.");
        else if (active) setRefreshError("Could not refresh order status. Check your connection; we'll retry automatically.");
      } finally { inFlight = false; }
    }
    void loadOrders(true);
    const timer = window.setInterval(() => void loadOrders(), 10000);
    const onVisibility = () => { if (!document.hidden) void loadOrders(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisibility); };
  }, [user, detail, params.orderNumber]);

  const matchingOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      const matchesSearch = !query || `${order.orderNumber} ${order.items.map((item) => item.productName).join(" ")}`.toLowerCase().includes(query);
      return matchesSearch && (filter === "all" || displayStatus(order.status) === filter);
    });
  }, [orders, search, filter]);

  if (loading) return <main className="container order-page"><p role="status">Loading account...</p></main>;
  if (authError) return <main className="container order-page"><div className="order-card"><p role="alert">{authError}</p><button className="checkout-secondary" onClick={() => void refresh()}>Try again</button></div></main>;
  if (!user) return <main className="container order-page"><div className="order-card"><h1>Sign in to view your orders</h1><Link className="checkout-primary" href="/login">Sign in</Link></div></main>;
  if (user.role === "ADMIN") return <main className="container order-page"><div className="order-card"><h1>Manage orders</h1><p>View and update customer orders from the admin dashboard.</p><Link className="checkout-secondary" href="/admin">Go to admin dashboard</Link></div></main>;

  const order = detail ? orders[0] : null;
  return <main className="container order-page">
    <div className="order-heading"><span className="section-kicker">YOUR ORIONIX ACCOUNT</span><h1>{detail ? "Order details" : "My orders"}</h1><p>{detail ? "Follow your order from placement to delivery." : "View and track all your orders in one place."}</p></div>
    {refreshError && <p className="order-refresh-error" role="status">{refreshError}</p>}
    {!detail && <Link className="order-back-link" href="/account"><ArrowLeft size={16} /> Back to account</Link>}
    {status ? <div className="order-card" role="status">{status}</div> : detail && order ? (
      <>
        <Link className="order-back-link" href="/orders"><ArrowLeft size={16} /> Back to my orders</Link>
        <div className="order-detail-grid">
          <div className="order-detail-main">
            <section className="order-card order-progress-card"><div className="order-card-heading"><div><span className="order-label">ORDER STATUS</span><h2>{statusLabels[order.status]}</h2><p>Order placed {new Date(order.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}</p></div><span className={`order-status order-stage-${displayStatus(order.status).toLowerCase()}`}>{statusLabels[order.status]}</span></div><OrderTimeline status={order.status} /></section>
            {order.shippingJob?.awb && <section className="order-card">
              <h2>Delivery tracking</h2>
              <p>{order.shippingJob.trackingStatus || "Preparing for pickup"}</p>
              {order.shippingJob.courier && <p>Courier: {order.shippingJob.courier}</p>}
              <p>Tracking number: {order.shippingJob.awb}</p>
              <a className="checkout-secondary" href={`https://shiprocket.co/tracking/${encodeURIComponent(order.shippingJob.awb)}`} target="_blank" rel="noreferrer">Track shipment</a>
            </section>}
            <section className="order-card"><h2>Items in your order</h2><div className="order-items">{order.items.map((item) => <div className="order-detail-item" key={item.id}><div className="order-detail-item-copy"><strong>{item.productName}</strong><span>Quantity: {item.quantity}</span></div><strong>{formatPrice(item.unitPricePaise * item.quantity)}</strong></div>)}</div></section>
            {order.paymentMethod === "ONLINE" && order.payments.some(payment => payment.status === "PENDING") && <ResumePhonepe orderNumber={order.orderNumber} />}
            {order.paymentMethod === "COD" && ["PENDING", "CONFIRMED", "PROCESSING"].includes(order.status) && (!order.shippingJob || order.shippingJob.state === "QUEUED") && <section className="order-card"><h2>Need to cancel?</h2><p>You can cancel this order before delivery booking starts.</p>{cancelError && <p role="alert">{cancelError}</p>}<button type="button" className="checkout-secondary" disabled={cancelling} onClick={() => void cancelOrder(order)}>{cancelling ? "Cancelling..." : "Cancel order"}</button></section>}
          </div>
          <aside className="order-detail-aside"><section className="order-card"><h2>Delivery address</h2><div className="order-detail-address"><strong>{order.customerName}</strong><p>{order.shippingLine1}{order.shippingLine2 ? `, ${order.shippingLine2}` : ""}<br />{order.shippingCity}, {order.shippingState} {order.shippingPostalCode}<br />{order.shippingCountry}<br />{order.phone}</p></div></section><section className="order-card"><h2>Order summary</h2><div className="order-line"><span>Subtotal</span><strong>{formatPrice(order.subtotalPaise)}</strong></div>{order.discountPaise > 0 && <div className="order-line"><span>Welcome offer</span><strong>− {formatPrice(order.discountPaise)}</strong></div>}<div className="order-line"><span>Delivery</span><span>{order.shippingPaise === 0 ? "Free" : formatPrice(order.shippingPaise)}</span></div><div className="order-line order-total"><span>Total</span><strong>{formatPrice(order.totalPaise)}</strong></div><p>{order.paymentMethod === "COD" ? "Cash on delivery" : "Online payment"} · {order.payments[0]?.status === "PAID" ? "Paid" : order.payments[0]?.status === "FAILED" ? "Payment failed" : order.payments[0]?.status === "CANCELLED" ? "Cancelled" : "Payment pending"}</p><div className="order-detail-number"><span>Order number</span><strong>{order.orderNumber}</strong></div></section></aside>
        </div>
      </>
    ) : !orders.length ? <div className="order-card"><h2>No orders yet</h2><p>When you place an order, it will appear here.</p><Link className="checkout-secondary" href="/shop">Explore products</Link></div> : (
      <>
        <div className="order-filters"><label className="order-search"><Search size={17} aria-hidden="true" /><input type="search" placeholder="Search by product or order number" aria-label="Search orders" value={search} onChange={(event) => { setSearch(event.target.value); setLimit(pageSize); }} /></label><label className="order-filter-label">Status<select value={filter} onChange={(event) => { setFilter(event.target.value); setLimit(pageSize); }}><option value="all">All orders</option>{Object.entries(statusLabels).filter(([value]) => value !== "PROCESSING").map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
        <p className="order-result-count" role="status">{matchingOrders.length} {matchingOrders.length === 1 ? "order" : "orders"}</p>
        <div className="order-summary-list">{matchingOrders.slice(0, limit).map((item) => <OrderSummary order={item} key={item.id} />)}</div>
        {matchingOrders.length === 0 && <div className="order-card"><p>No orders match your search or filter.</p></div>}
        {matchingOrders.length > limit && <button className="checkout-secondary order-load-more" type="button" onClick={() => setLimit((current) => current + pageSize)}>Show more orders</button>}
      </>
    )}
  </main>;
}
