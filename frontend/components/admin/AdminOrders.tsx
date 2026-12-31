"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, formatPrice } from "@/lib/api";
import { displayStatus, statusLabels } from "@/components/orders/OrderTimeline";
import type { Order, OrderStatus } from "@/lib/types";
import { ParcelForm } from "@/components/admin/ParcelForm";

const stageOptions: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED"],
  CONFIRMED: ["SHIPPED", "DELIVERED", "CANCELLED"],
  PROCESSING: ["SHIPPED", "DELIVERED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [], CANCELLED: [], RETURNED: [],
};

export function AdminOrders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [selected, setSelected] = useState<Order | null>(null);
  const [message, setMessage] = useState("Loading orders...");
  const [refreshError, setRefreshError] = useState("");
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState("");
  const [shippingEnabled, setShippingEnabled] = useState<boolean | null>(null);
  const [parcelAction, setParcelAction] = useState<"confirm" | "book" | null>(null);
  const updating = useRef(false);
  const requestVersion = useRef(0);
  const pendingCount = orders.filter((order) => order.status === "PENDING" && (order.paymentMethod === "COD" || order.payments.some(payment => payment.status === "PAID"))).length;

  const load = useCallback(async () => {
    requestVersion.current += 1;
    setMessage("Loading orders...");
    try { setOrders(await api.adminOrders()); setMessage(""); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not load orders."); }
  }, []);
  useEffect(() => {
    void api.shippingConfig().then(result => setShippingEnabled(result.enabled)).catch(() => setShippingEnabled(null));
  }, []);
  useEffect(() => {
    let active = true;
    let inFlight = false;
    void load();
    async function refreshOrders() {
      if (inFlight || updating.current || document.hidden) return;
      inFlight = true;
      const version = requestVersion.current;
      try {
        const updated = await api.adminOrders();
        if (active && !updating.current && version === requestVersion.current) {
          setOrders(updated);
          setRefreshError("");
          setSelected((current) => current ? updated.find((order) => order.id === current.id) ?? current : null);
        }
      } catch { if (active) setRefreshError("Could not refresh orders. Check your connection; we'll retry automatically."); }
      finally { inFlight = false; }
    }
    const timer = window.setInterval(() => void refreshOrders(), 10000);
    const onVisibility = () => { if (!document.hidden) void refreshOrders(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisibility); };
  }, [load]);

  async function update(action: () => Promise<Order>) {
    if (updating.current) return;
    updating.current = true;
    requestVersion.current += 1;
    setBusy(true); setMessage(""); setSuccess("");
    try {
      const order = await action();
      setOrders((previous) => previous.map((item) => item.id === order.id ? order : item));
      setSelected(order);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not update order."); }
    finally { updating.current = false; setBusy(false); }
  }

  if (selected) return <Card className="dashboard-panel admin-order-detail"><div className="dashboard-panel-heading"><div><h2>{selected.orderNumber}</h2><p>{new Date(selected.createdAt).toLocaleString("en-IN")}</p></div><Button variant="outline" onClick={() => { setSelected(null); setParcelAction(null); setMessage(""); setSuccess(""); }}>Back to orders</Button></div>
    {message && <p className="admin-error" role="alert">{message}</p>}
    {refreshError && <p className="admin-error" role="status">{refreshError}</p>}
    <div className="admin-order-content"><p><strong>Status:</strong> <span className={`order-stage-badge order-stage-${displayStatus(selected.status).toLowerCase()}`}>{statusLabels[selected.status]}</span></p><p><strong>Payment:</strong> {selected.paymentMethod === "COD" ? "COD" : "PhonePe"} - {selected.payments[0]?.status ?? "PENDING"}</p><p><strong>Customer:</strong> {selected.customerName} · {selected.phone}</p><p><strong>Email:</strong> {selected.email || "Not provided"}</p><p><strong>Address:</strong> {selected.shippingLine1}{selected.shippingLine2 ? `, ${selected.shippingLine2}` : ""}, {selected.shippingCity}, {selected.shippingState}, {selected.shippingPostalCode}, {selected.shippingCountry}</p><div className="admin-order-items">{selected.items.map((item) => <div key={item.id}><span>{item.productName} × {item.quantity}</span><strong>{formatPrice(item.unitPricePaise * item.quantity)}</strong></div>)}</div><p><strong>Delivery:</strong> Free</p>{selected.discountPaise > 0 && <p><strong>Welcome offer:</strong> − {formatPrice(selected.discountPaise)}</p>}<p><strong>Total:</strong> {formatPrice(selected.totalPaise)}</p>{selected.paymentMethod === "ONLINE" && selected.payments.some(payment => payment.status === "PENDING") && <section className="admin-parcel-form">
      <h3>PhonePe payment recovery</h3>
      {selected.payments.some(payment => payment.recoveryReason) ? <p className="admin-error" role="alert">Payment needs review. Stock remains reserved until PhonePe confirms the outcome. Check the PhonePe dashboard using the order reference.</p> : <p>Payment verification is pending. The system will check automatically.</p>}
      <Button variant="outline" disabled={busy} onClick={() => void update(() => api.recheckPhonepe(selected.orderNumber))}>Recheck with PhonePe</Button>
      {selected.payments.some(payment => payment.recoveryReason === "GATEWAY_ORDER_NOT_FOUND") && <Button variant="outline" disabled={busy} onClick={() => {
        if (!window.confirm("First verify in the PhonePe dashboard that this order has no successful or pending payment. Releasing stock cancels the order. Continue only after that verification.")) return;
        const confirmation = window.prompt(`Enter ${selected.orderNumber} to confirm you verified no payment in PhonePe.`);
        if (confirmation !== selected.orderNumber) return;
        void update(() => api.releaseReviewedPhonepe(selected.orderNumber));
      }}>Release reviewed reservation</Button>}
    </section>}<div className="admin-order-actions">
      {stageOptions[selected.status].length > 0 && (
        <div className="admin-stage-control">
          <label htmlFor="order-stage">Change order stage</label>
          <select id="order-stage" value={selected.status} disabled={busy}
            onChange={(event) => {
              const status = event.target.value as OrderStatus;
              if (!stageOptions[selected.status].includes(status)) return;
              if (status === "CONFIRMED" && shippingEnabled) { setParcelAction("confirm"); return; }
              if (status === "CONFIRMED" && shippingEnabled === null) { setMessage("Could not verify delivery settings. Refresh the page before confirming."); return; }
              if (status === "CANCELLED" && !window.confirm("Cancel this order and return its items to stock?")) return;
              if (status === "DELIVERED" && selected.status !== "SHIPPED" && !window.confirm("Mark this order as delivered? This skips the remaining stages.")) return;
              void update(() => api.updateOrderStatus(selected.orderNumber, status));
            }}>
            <option value={selected.status}>{statusLabels[selected.status]} (current)</option>
              {stageOptions[selected.status].filter(status => !shippingEnabled || selected.status !== "PENDING" || ["CONFIRMED", "CANCELLED"].includes(status)).map((status) => (
              <option key={status} value={status}
                disabled={(selected.paymentMethod === "ONLINE" && !selected.payments.some(payment => payment.status === "PAID")) || (!!selected.shippingJob && status !== "CANCELLED") || (status === "CANCELLED" && (selected.payments.some((payment) => payment.status === "PAID") || (!!selected.shippingJob && !["QUEUED", "STOPPED"].includes(selected.shippingJob.state))))}>
                {statusLabels[status]}
              </option>
            ))}
          </select>
          <small>{busy ? "Saving..." : "Selecting a stage saves it immediately."}</small>
        </div>
      )}
      {selected.status === "DELIVERED" && selected.payments.some((payment) => payment.method === "COD" && payment.status === "PENDING") && <Button disabled={busy} onClick={() => { if (window.confirm("Confirm that the COD payment has been collected?")) void update(() => api.collectCodPayment(selected.orderNumber)); }}>Mark payment collected</Button>}
    </div>
    {parcelAction && <ParcelForm key={selected.id + parcelAction} busy={busy} onCancel={() => setParcelAction(null)} onSubmit={parcel => {
      const action = parcelAction;
      void update(async () => {
        const result = action === "confirm" ? await api.updateOrderStatus(selected.orderNumber, "CONFIRMED", parcel) : await api.bookShipping(selected.orderNumber, parcel);
        setParcelAction(null);
        return result;
      });
    }} />}
    {shippingEnabled && selected.status === "CONFIRMED" && !selected.shippingJob && !parcelAction && <Button variant="outline" onClick={() => setParcelAction("book")}>Book delivery</Button>}
    {selected.shippingJob && <section className="admin-parcel-form">
      <h3>Delivery booking</h3>
      <p>Booking status · {selected.shippingJob.state.replaceAll("_", " ")}</p>
      {selected.shippingJob.trackingStatus && <p>Tracking · {selected.shippingJob.trackingStatus}</p>}
      {selected.shippingJob.courier && <p>Courier · {selected.shippingJob.courier}</p>}
      {selected.shippingJob.awb && <p>AWB · {selected.shippingJob.awb}</p>}
      {selected.shippingJob.pickupDate && <p>Pickup · {selected.shippingJob.pickupDate}</p>}
      {selected.shippingJob.error && <p role="alert" className="admin-error">{selected.shippingJob.error}</p>}
      {!["CANCELLED", "DELIVERED", "SHIPPED", "RETURNED"].includes(selected.status) && selected.shippingJob.providerOrderId && <Button variant="outline" disabled={busy} onClick={() => {
        if (window.confirm("Check Shiprocket for order cancellation? If confirmed, this cancels the Orionix order and returns its items to stock.")) void update(() => api.syncShippingCancellation(selected.orderNumber));
      }}>Sync cancelled order</Button>}
      {selected.shippingJob.state === "REVIEW" && (["CONFIG", "CREATE", "ASSIGN_REJECTED"].includes(selected.shippingJob.failedStep ?? "") || (selected.shippingJob.failedStep === "INTERRUPTED" && !selected.shippingJob.shipmentId)
        ? <Button variant="outline" disabled={busy} onClick={() => { if (window.confirm("Check Shiprocket for this order first. Retry booking now?")) void update(() => api.retryShipping(selected.orderNumber)); }}>Retry booking</Button>
        : <p>Check this shipment in Shiprocket before taking further action. Automatic retries are paused to avoid duplicate charges.</p>)}
      {selected.shippingJob.state === "REVIEW" && !!selected.shippingJob.shipmentId && <ReconcileForm busy={busy} onSubmit={(awb, pickupRequested) => {
        void update(() => api.reconcileShipping(selected.orderNumber, awb, pickupRequested));
      }} />}
    </section>}
    {success && <p role="status" className="admin-stage-success">{success}</p>}</div>
  </Card>;

  return <Card className="dashboard-panel"><div className="dashboard-panel-heading"><div><h2>Orders</h2><p>View and manage orders. Updates about every 10 seconds.</p>{!message && pendingCount > 0 && <p role="status"><strong>{pendingCount} pending {pendingCount === 1 ? "order needs" : "orders need"} your review.</strong> Pending orders reserve stock until cancelled.</p>}</div><Button variant="outline" onClick={() => void load()}>Refresh</Button></div>{refreshError && <p className="admin-error" role="status">{refreshError}</p>}{message ? <p className="dashboard-empty" role="status">{message}</p> : orders.length ? <Table className="dashboard-table"><TableHeader><TableRow><TableHead>Order</TableHead><TableHead>Customer</TableHead><TableHead>Date</TableHead><TableHead>Total</TableHead><TableHead>Status</TableHead><TableHead>Payment</TableHead><TableHead><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader><TableBody>{orders.map((order) => <TableRow key={order.id}><TableCell className="dashboard-product-name">{order.orderNumber}</TableCell><TableCell>{order.customerName}</TableCell><TableCell>{new Date(order.createdAt).toLocaleDateString("en-IN")}</TableCell><TableCell>{formatPrice(order.totalPaise)}</TableCell><TableCell><span className={`order-stage-badge order-stage-${displayStatus(order.status).toLowerCase()}`}>{statusLabels[order.status]}</span></TableCell><TableCell>{order.payments[0]?.status ?? "PENDING"}</TableCell><TableCell><Button variant="ghost" onClick={() => setSelected(order)}>View</Button></TableCell></TableRow>)}</TableBody></Table> : <p className="dashboard-empty">No orders yet.</p>}</Card>;
}

function ReconcileForm({ busy, onSubmit }: { busy: boolean; onSubmit: (awb: string, pickupRequested: boolean) => void }) {
  const [awb, setAwb] = useState("");
  const [pickupRequested, setPickupRequested] = useState(false);
  const [checked, setChecked] = useState(false);
  return <form className="admin-parcel-form" onSubmit={event => {
    event.preventDefault();
    if (checked) onSubmit(awb.trim(), pickupRequested);
  }}>
    <h3>Reconcile shipment</h3>
    <p>Check the order in Shiprocket first. Enter its AWB to verify the saved shipment.</p>
    <label>AWB number <input required pattern="[a-zA-Z0-9]{5,40}" value={awb} onChange={event => setAwb(event.target.value)} /></label>
    <label><input type="checkbox" checked={pickupRequested} onChange={event => setPickupRequested(event.target.checked)} /> Pickup already requested</label>
    <label><input type="checkbox" required checked={checked} onChange={event => setChecked(event.target.checked)} /> I checked the shipment and pickup status in Shiprocket.</label>
    <Button type="submit" disabled={busy || !checked}>Verify and resume</Button>
  </form>;
}
