"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, formatPrice } from "@/lib/api";
import { displayStatus, statusLabels } from "@/components/orders/OrderTimeline";
import type { Order, OrderStatus } from "@/lib/types";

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
  const updating = useRef(false);
  const requestVersion = useRef(0);
  const pendingCount = orders.filter((order) => order.status === "PENDING").length;

  const load = useCallback(async () => {
    requestVersion.current += 1;
    setMessage("Loading orders...");
    try { setOrders(await api.adminOrders()); setMessage(""); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not load orders."); }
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

  if (selected) return <Card className="dashboard-panel admin-order-detail"><div className="dashboard-panel-heading"><div><h2>{selected.orderNumber}</h2><p>{new Date(selected.createdAt).toLocaleString("en-IN")}</p></div><Button variant="outline" onClick={() => { setSelected(null); setMessage(""); setSuccess(""); }}>Back to orders</Button></div>
    {message && <p className="admin-error" role="alert">{message}</p>}
    {refreshError && <p className="admin-error" role="status">{refreshError}</p>}
    <div className="admin-order-content"><p><strong>Status:</strong> <span className={`order-stage-badge order-stage-${displayStatus(selected.status).toLowerCase()}`}>{statusLabels[selected.status]}</span></p><p><strong>Payment:</strong> COD · {selected.payments[0]?.status ?? "PENDING"}</p><p><strong>Customer:</strong> {selected.customerName} · {selected.phone}</p><p><strong>Email:</strong> {selected.email || "Not provided"}</p><p><strong>Address:</strong> {selected.shippingLine1}{selected.shippingLine2 ? `, ${selected.shippingLine2}` : ""}, {selected.shippingCity}, {selected.shippingState}, {selected.shippingPostalCode}, {selected.shippingCountry}</p><div className="admin-order-items">{selected.items.map((item) => <div key={item.id}><span>{item.productName} × {item.quantity}</span><strong>{formatPrice(item.unitPricePaise * item.quantity)}</strong></div>)}</div><p><strong>Delivery:</strong> Free</p><p><strong>Total:</strong> {formatPrice(selected.totalPaise)}</p><div className="admin-order-actions">
      {stageOptions[selected.status].length > 0 && (
        <div className="admin-stage-control">
          <label htmlFor="order-stage">Change order stage</label>
          <select id="order-stage" value={selected.status} disabled={busy}
            onChange={(event) => {
              const status = event.target.value as OrderStatus;
              if (!stageOptions[selected.status].includes(status)) return;
              if (status === "CANCELLED" && !window.confirm("Cancel this order and return its items to stock?")) return;
              if (status === "DELIVERED" && selected.status !== "SHIPPED" && !window.confirm("Mark this order as delivered? This skips the remaining stages.")) return;
              void update(() => api.updateOrderStatus(selected.orderNumber, status));
            }}>
            <option value={selected.status}>{statusLabels[selected.status]} (current)</option>
            {stageOptions[selected.status].map((status) => (
              <option key={status} value={status}
                disabled={status === "CANCELLED" && selected.payments.some((payment) => payment.status === "PAID")}>
                {statusLabels[status]}
              </option>
            ))}
          </select>
          <small>{busy ? "Saving..." : "Selecting a stage saves it immediately."}</small>
        </div>
      )}
      {selected.status === "DELIVERED" && selected.payments.some((payment) => payment.method === "COD" && payment.status === "PENDING") && <Button disabled={busy} onClick={() => { if (window.confirm("Confirm that the COD payment has been collected?")) void update(() => api.collectCodPayment(selected.orderNumber)); }}>Mark payment collected</Button>}
    </div>
    {success && <p role="status" className="admin-stage-success">{success}</p>}</div>
  </Card>;

  return <Card className="dashboard-panel"><div className="dashboard-panel-heading"><div><h2>Orders</h2><p>View and manage COD orders. Updates about every 10 seconds.</p>{!message && pendingCount > 0 && <p role="status"><strong>{pendingCount} pending {pendingCount === 1 ? "order needs" : "orders need"} your review.</strong> Pending orders reserve stock until cancelled.</p>}</div><Button variant="outline" onClick={() => void load()}>Refresh</Button></div>{refreshError && <p className="admin-error" role="status">{refreshError}</p>}{message ? <p className="dashboard-empty" role="status">{message}</p> : orders.length ? <Table className="dashboard-table"><TableHeader><TableRow><TableHead>Order</TableHead><TableHead>Customer</TableHead><TableHead>Date</TableHead><TableHead>Total</TableHead><TableHead>Status</TableHead><TableHead>Payment</TableHead><TableHead><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader><TableBody>{orders.map((order) => <TableRow key={order.id}><TableCell className="dashboard-product-name">{order.orderNumber}</TableCell><TableCell>{order.customerName}</TableCell><TableCell>{new Date(order.createdAt).toLocaleDateString("en-IN")}</TableCell><TableCell>{formatPrice(order.totalPaise)}</TableCell><TableCell><span className={`order-stage-badge order-stage-${displayStatus(order.status).toLowerCase()}`}>{statusLabels[order.status]}</span></TableCell><TableCell>{order.payments[0]?.status ?? "PENDING"}</TableCell><TableCell><Button variant="ghost" onClick={() => setSelected(order)}>View</Button></TableCell></TableRow>)}</TableBody></Table> : <p className="dashboard-empty">No orders yet.</p>}</Card>;
}
