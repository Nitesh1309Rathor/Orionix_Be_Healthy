"use client";

import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, formatPrice } from "@/lib/api";
import type { Order } from "@/lib/types";

// PROCESSING is a legacy status that is displayed as Confirmed in the dashboard.
function isPrintable(order: Order) {
  return order.status === "CONFIRMED" || order.status === "PROCESSING";
}

function DeliverySlip({ order }: { order: Order }) {
  const payment = order.payments.find((item) => item.method === order.paymentMethod);
  const paymentLabel = order.paymentMethod === "COD" ? "Cash on delivery" : "Online payment";
  const amountDue = order.paymentMethod === "COD" && payment?.status !== "PAID";

  return (
    <article className="delivery-slip">
      <header className="delivery-slip-header">
        <div><strong>ORIONIX</strong><p>Delivery slip</p></div>
        <div><strong>Order</strong><p>{order.orderNumber}</p><p>{new Date(order.createdAt).toLocaleDateString("en-IN")}</p></div>
      </header>
      <section className="delivery-slip-address">
        <h2>Deliver to</h2>
        <strong>{order.customerName}</strong>
        <p>{order.shippingLine1}</p>
        {order.shippingLine2 && <p>{order.shippingLine2}</p>}
        <p>{order.shippingCity}, {order.shippingState} - {order.shippingPostalCode}</p>
        <p>{order.shippingCountry}</p>
        <p>Phone: {order.phone}</p>
      </section>
      <table className="delivery-slip-items">
        <thead><tr><th>Item</th><th>Qty</th><th>Amount</th></tr></thead>
        <tbody>{order.items.map((item) => <tr key={item.id}><td>{item.productName}</td><td>{item.quantity}</td><td>{formatPrice(item.unitPricePaise * item.quantity)}</td></tr>)}</tbody>
      </table>
      <div className="delivery-slip-total"><span>Delivery</span><span>{order.shippingPaise === 0 ? "Free" : formatPrice(order.shippingPaise)}</span></div>
      <div className="delivery-slip-total"><strong>Order total</strong><strong>{formatPrice(order.totalPaise)}</strong></div>
      <div className="delivery-slip-payment">
        <strong>{paymentLabel}</strong>
        <span>{amountDue ? `Collect ${formatPrice(order.totalPaise)}` : `Payment status: ${payment?.status ?? "PENDING"}`}</span>
      </div>
    </article>
  );
}

export function AdminDeliverySlips() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [printOrders, setPrintOrders] = useState<Order[]>([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [printing, setPrinting] = useState(false);

  const load = useCallback(async (initial = false) => {
    try {
      const available = (await api.adminOrders()).filter(isPrintable);
      setOrders(available);
      setSelected((current) => current.filter((id) => available.some((order) => order.id === id)));
      setMessage("");
    } catch {
      setMessage("Could not load confirmed orders. Please check your connection and retry.");
    } finally {
      if (initial) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(true);
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 10000);
    const onVisibility = () => { if (!document.hidden) void load(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisibility); };
  }, [load]);

  async function printSelected() {
    if (!selected.length || printing) return;
    setPrinting(true);
    setMessage("");
    try {
      // Check again so a cancelled or shipped order is not printed from a stale list.
      const available = (await api.adminOrders()).filter(isPrintable);
      const slips = available.filter((order) => selected.includes(order.id));
      setOrders(available);
      if (slips.length !== selected.length) {
        setSelected(slips.map((order) => order.id));
        setMessage("Some selected orders are no longer confirmed. Please review the list and try again.");
        return;
      }
      flushSync(() => setPrintOrders(slips));
      window.print();
    } catch {
      setMessage("Could not verify the orders for printing. Please try again.");
    } finally {
      setPrinting(false);
    }
  }

  return (
    <>
      <Card className="dashboard-panel delivery-queue">
        <div className="dashboard-panel-heading">
          <div><h2>Confirmed orders</h2><p>Select orders to print their delivery slips. Orders leave this list when shipped or cancelled.</p></div>
          <div className="delivery-queue-actions">
            <Button variant="outline" onClick={() => void load()}>Refresh</Button>
            <Button onClick={() => void printSelected()} disabled={!selected.length || printing}><Printer size={16} /> {printing ? "Preparing..." : `Print selected (${selected.length})`}</Button>
          </div>
        </div>
        {message && <p className="admin-error" role="alert">{message}</p>}
        {loading ? <p className="dashboard-empty" role="status">Loading confirmed orders...</p> : orders.length === 0 ? <p className="dashboard-empty">No confirmed orders to print.</p> : (
          <Table className="dashboard-table">
            <TableHeader><TableRow>
              <TableHead><input type="checkbox" aria-label="Select all confirmed orders" checked={selected.length === orders.length} onChange={(event) => setSelected(event.target.checked ? orders.map((order) => order.id) : [])} /></TableHead>
              <TableHead>Order</TableHead><TableHead>Customer</TableHead><TableHead>Delivery city</TableHead><TableHead>Date</TableHead><TableHead>Total</TableHead>
            </TableRow></TableHeader>
            <TableBody>{orders.map((order) => <TableRow key={order.id}>
              <TableCell><input type="checkbox" aria-label={`Select order ${order.orderNumber}`} checked={selected.includes(order.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, order.id] : current.filter((id) => id !== order.id))} /></TableCell>
              <TableCell className="dashboard-product-name">{order.orderNumber}</TableCell><TableCell>{order.customerName}</TableCell><TableCell>{order.shippingCity}</TableCell><TableCell>{new Date(order.createdAt).toLocaleDateString("en-IN")}</TableCell><TableCell>{formatPrice(order.totalPaise)}</TableCell>
            </TableRow>)}</TableBody>
          </Table>
        )}
      </Card>
      <div className="delivery-print" aria-hidden="true">{printOrders.map((order) => <DeliverySlip key={order.id} order={order} />)}</div>
    </>
  );
}
