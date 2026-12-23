"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MapPin, PackageCheck, ShoppingBag } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { AddressForm } from "@/components/checkout/AddressForm";
import { api, ApiError, formatPrice } from "@/lib/api";
import type { Address, Cart, CheckoutPreview } from "@/lib/types";

export function CheckoutPage() {
  const router = useRouter();
  const { user, loading, error: authError, refresh, mergeError } = useAuth();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [cart, setCart] = useState<Cart | null>(null);
  const [preview, setPreview] = useState<CheckoutPreview | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [orderUncertain, setOrderUncertain] = useState(false);

  const load = useCallback(async () => {
    if (!user || user.role !== "CUSTOMER" || !user.emailVerifiedAt) return;
    const pendingKey = `orionix:pending-cod:${user.id}`;
    setStatus("Loading checkout..."); setError("");
    try {
      const pending = localStorage.getItem(pendingKey) || sessionStorage.getItem(pendingKey);
      if (pending) {
        localStorage.setItem(pendingKey, pending);
        try {
          const order = await api.order(`ORX-${pending.toUpperCase()}`);
          localStorage.removeItem(pendingKey);
          sessionStorage.removeItem(pendingKey);
          router.replace(`/orders/${encodeURIComponent(order.orderNumber)}`);
          return;
        } catch (err) {
          if (!(err instanceof ApiError && err.status === 404)) throw err;
        }
      }
      const [saved, currentCart] = await Promise.all([api.addresses(), api.cart()]);
      setAddresses(saved); setSelectedId(saved[0]?.id ?? ""); setCart(currentCart);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not load checkout."); }
    finally { setStatus(""); }
  }, [router, user]);

  useEffect(() => { if (user && !mergeError) void load(); }, [user, mergeError, load]);

  async function review() {
    const selected = addresses.find((address) => address.id === selectedId);
    if (!selected || !user || busy) return;
    setBusy(true); setError(""); setPreview(null);
    try { setPreview(await api.previewCheckout(selected, user.email)); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not review checkout."); }
    finally { setBusy(false); }
  }

  async function placeOrder() {
    if (!preview?.orderPlacementEnabled || !selectedId || busy) return;
    setBusy(true); setError(""); setOrderUncertain(false);
    try {
      if (!user) return;
      const pendingKey = `orionix:pending-cod:${user.id}`;
      const requestId = localStorage.getItem(pendingKey) || sessionStorage.getItem(pendingKey) || crypto.randomUUID();
      localStorage.setItem(pendingKey, requestId);
      const items = preview.items.map((item) => ({ productId: item.product.id, quantity: item.quantity, pricePaise: item.product.pricePaise }));
      const order = await api.placeCodOrder(selectedId, requestId, items);
      localStorage.removeItem(pendingKey);
      sessionStorage.removeItem(pendingKey);
      router.replace(`/orders/${encodeURIComponent(order.orderNumber)}`);
    } catch (err) {
      const uncertain = !(err instanceof ApiError) || err.status >= 500;
      setOrderUncertain(uncertain);
      setError(uncertain ? "We couldn't confirm whether your order was placed. Check My orders or reload this page before retrying." : err.message);
      setPreview(null);
    } finally { setBusy(false); }
  }

  if (loading) return <main className="container checkout-page"><p role="status">Checking your account...</p></main>;
  if (authError) return <main className="container checkout-page"><div className="checkout-panel"><p role="alert">{authError}</p><button className="checkout-secondary" onClick={() => void refresh()}>Try again</button></div></main>;
  if (!user) return <main className="container checkout-page"><div className="checkout-signin"><span className="checkout-icon"><ShoppingBag size={24} /></span><h1>Sign in to continue</h1><p>Create an account or sign in before checkout. Your guest bag will be merged into your account when possible.</p><div className="checkout-actions"><Link className="checkout-primary" href="/login?next=checkout">Sign in</Link><Link className="checkout-secondary" href="/signup?next=checkout">Create account</Link></div><Link className="checkout-back" href="/cart">Back to your bag</Link></div></main>;
  if (user.role === "ADMIN") return <main className="container checkout-page"><div className="checkout-panel"><h1>Admin account</h1><p>Checkout is available to customer accounts.</p><Link className="checkout-secondary" href="/admin">Go to admin dashboard</Link></div></main>;
  if (!user.emailVerifiedAt) return <main className="container checkout-page"><div className="checkout-panel"><h1>Verify your email</h1><p>Verify your email address before placing an order. Your bag is saved.</p><Link className="checkout-secondary" href="/account">Go to your account</Link></div></main>;
  if (mergeError) return <main className="container checkout-page"><div className="checkout-panel"><h1>Check your guest bag</h1><p>Your guest bag could not be merged: {mergeError}</p><p>Visit your account to retry the merge before continuing.</p><Link className="checkout-secondary" href="/account">Go to account</Link></div></main>;

  return (
    <main className="container checkout-page">
      <div className="checkout-heading"><span className="section-kicker">ALMOST THERE</span><h1>Checkout</h1><p>Choose a delivery address and review your bag.</p></div>
      {status && <p role="status">{status}</p>}
      {error && <div className="checkout-error" role="alert">{error} {orderUncertain && <Link href="/orders">View my orders</Link>} {!cart && <button onClick={() => void load()}>Try again</button>}</div>}
      {cart && !cart.items.length ? <div className="checkout-panel"><h2>Your bag is empty</h2><p>Add something to your bag before checkout.</p><Link className="checkout-secondary" href="/shop">Explore products</Link></div> : cart && (
        <div className="checkout-grid">
          <div className="checkout-content">
            <section className="checkout-panel"><div className="checkout-section-title"><span className="checkout-icon"><MapPin size={20} /></span><div><h2>Delivery address</h2><p>Saved to your account for future visits.</p></div></div>
              {addresses.length > 0 && <fieldset className="checkout-addresses"><legend className="sr-only">Choose a delivery address</legend>{addresses.map((address) => <label className={selectedId === address.id ? "checkout-address selected" : "checkout-address"} key={address.id}><input type="radio" name="address" disabled={busy} checked={selectedId === address.id} onChange={() => { setSelectedId(address.id); setPreview(null); }} /><span><strong>{address.fullName}</strong><span>{address.line1}{address.line2 ? `, ${address.line2}` : ""}</span><span>{address.city}, {address.state} {address.postalCode}, {address.country}</span><span>{address.phone}</span></span></label>)}</fieldset>}
              {!showForm && <button className="checkout-secondary" disabled={busy} onClick={() => setShowForm(true)}>{addresses.length ? "Add another address" : "Add delivery address"}</button>}
              {showForm && <AddressForm name={user.name} onCancel={() => setShowForm(false)} onSaved={(address) => { setAddresses((previous) => [address, ...previous]); setSelectedId(address.id); setPreview(null); setShowForm(false); }} />}
            </section>
            <section className="checkout-panel"><div className="checkout-section-title"><span className="checkout-icon"><PackageCheck size={20} /></span><div><h2>Payment method</h2><p>Cash on delivery</p></div></div><p className="checkout-muted">Pay when your order is delivered.</p></section>
          </div>
          <aside className="checkout-panel checkout-summary"><h2>Your order</h2>{(preview?.items ?? cart.items).map((item) => <div className="checkout-line" key={item.product.id}><span>{item.product.name} × {item.quantity}</span><strong>{formatPrice(item.lineTotalPaise)}</strong></div>)}<div className="checkout-line checkout-subtotal"><span>Subtotal</span><strong>{formatPrice(preview?.subtotalPaise ?? cart.subtotalPaise)}</strong></div><div className="checkout-line"><span>Delivery</span><span>Free</span></div><div className="checkout-line"><span>Total</span><strong>{formatPrice(preview?.totalPaise ?? cart.subtotalPaise)}</strong></div>
            {preview?.unavailableItems.map((item) => <p className="checkout-error" key={item.productId}>{item.name} is unavailable in the requested quantity. Update your bag.</p>)}
            {preview && !preview.orderPlacementEnabled && <p className="checkout-muted" role="status">Please resolve the issues in your bag and review again.</p>}
            <button className="checkout-primary" type="button" onClick={review} disabled={!selectedId || busy || showForm}>{busy ? "Checking..." : "Review checkout"}</button><button className="checkout-place" type="button" onClick={placeOrder} disabled={!preview?.orderPlacementEnabled || busy || showForm}>{busy ? "Please wait..." : "Place COD order"}</button><Link className="checkout-back" href="/cart">Back to your bag</Link>
          </aside>
        </div>
      )}
    </main>
  );
}
