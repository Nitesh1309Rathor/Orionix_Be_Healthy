"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { api } from "@/lib/api";

export function PhonepeReturn() {
  const { user, loading } = useAuth();
  const [order, setOrder] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("order") ?? "";
    if (/^ORX-[0-9A-F-]{36}$/.test(value)) setOrder(value);
    else setError("Invalid payment reference. Check My orders.");
  }, []);
  const verify = useCallback(async () => {
    if (!order || !user) return;
    setBusy(true); setError("");
    try {
      const result = await api.verifyPhonepe(order);
      setStatus(result.status);
      if (["PAID", "FAILED", "CANCELLED"].includes(result.status)) {
        const key = localStorage.getItem(`orionix:phonepe-key:${order}`);
        if (key) { localStorage.removeItem(key); localStorage.removeItem(`orionix:phonepe-key:${order}`); }
        sessionStorage.removeItem("orionix:buy-now");
        sessionStorage.removeItem(`orionix:welcome-shown:${user.id}:cart`);
      }
    } catch (err) { setError(err instanceof Error ? err.message : "Could not verify payment."); }
    finally { setBusy(false); }
  }, [order, user]);
  useEffect(() => { if (!loading && user && order) void verify(); }, [loading, user, order, verify]);
  return <main className="container checkout-page"><section className="checkout-panel">
    <h1>PhonePe payment</h1>
    {loading || busy ? <p role="status">Checking payment status…</p> : null}
    {!loading && !user && <p><Link href="/login">Sign in</Link> to check your payment in My orders.</p>}
    {error && <p role="alert">{error}</p>}
    {status === "PAID" && <p role="status">Payment verified. Your order is awaiting confirmation.</p>}
    {status === "FAILED" && <p role="status">Payment failed. Your order was cancelled and stock returned. You can try checkout again.</p>}
    {status === "CANCELLED" && <p role="status">This payment request was cancelled. You can return to checkout.</p>}
    {status === "PENDING" && <p role="status">Payment is still pending. Check again before making another payment.</p>}
    {!busy && user && order && !["PAID", "FAILED", "CANCELLED"].includes(status) && <button className="checkout-secondary" onClick={() => void verify()}>Check payment status</button>}
    <p><Link className="checkout-secondary" href={order ? `/orders/${encodeURIComponent(order)}` : "/orders"}>View my order</Link></p>
  </section></main>;
}
