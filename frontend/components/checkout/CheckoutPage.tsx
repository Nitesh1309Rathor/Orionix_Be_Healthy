"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Banknote, CreditCard, LockKeyhole, MapPin, PackageCheck, ShieldCheck, ShoppingBag, Smartphone, X } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { AddressForm } from "@/components/checkout/AddressForm";
import { productSavings } from "@/components/cart/AppliedOffer";
import { WelcomeOfferPopup } from "@/components/checkout/WelcomeOfferPopup";
import { api, ApiError, formatPrice } from "@/lib/api";
import type { Address, Cart, CheckoutPreview } from "@/lib/types";

function reviewSignature(addressId: string, preview: CheckoutPreview) {
  return JSON.stringify([addressId, preview.items.map(item => [item.product.id, item.quantity, item.lineTotalPaise]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))), preview.discountPaise, preview.shippingPaise, preview.totalPaise]);
}

export function CheckoutPage({ paymentPage = false }: { paymentPage?: boolean }) {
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
  const [checking, setChecking] = useState(false);
  const [reviewVersion, setReviewVersion] = useState(0);
  const [showWelcome, setShowWelcome] = useState(false);
  const welcomeShown = useRef(false);
  const addressDialog = useRef<HTMLDialogElement>(null);
  const [buyNowSlug, setBuyNowSlug] = useState<string | null>(null);
  const [modeReady, setModeReady] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"COD" | "ONLINE">("COD");
  const [confirmedReview, setConfirmedReview] = useState("");
  const [paymentReviewValid, setPaymentReviewValid] = useState(false);

  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get("buyNow") || sessionStorage.getItem("orionix:buy-now");
    if (slug) sessionStorage.setItem("orionix:buy-now", slug);
    setBuyNowSlug(slug);
    setModeReady(true);
  }, []);

  const load = useCallback(async () => {
    if (!modeReady || !user || user.role !== "CUSTOMER" || !user.emailVerifiedAt) return;
    const pendingKey = `orionix:pending-cod:${user.id}${buyNowSlug ? `:buy:${buyNowSlug}` : ""}`;
    setStatus("Loading checkout..."); setError("");
    try {
      const onlineKey = `orionix:pending-phonepe:${user.id}${buyNowSlug ? `:buy:${buyNowSlug}` : ""}`;
      const onlineRequest = localStorage.getItem(onlineKey);
      if (onlineRequest) {
        const number = `ORX-${onlineRequest.toUpperCase()}`;
        try {
          const existing = await api.order(number);
          localStorage.setItem(`orionix:phonepe-key:${number}`, onlineKey);
          if (existing.payments.some(payment => ["PAID", "FAILED", "CANCELLED"].includes(payment.status))) {
            localStorage.removeItem(onlineKey);
            localStorage.removeItem(`orionix:phonepe-key:${number}`);
          }
          router.replace(`/orders/${encodeURIComponent(number)}`);
          return;
        } catch (err) {
          if (!(err instanceof ApiError && err.status === 404)) throw err;
        }
      }
      const pending = localStorage.getItem(pendingKey) || sessionStorage.getItem(pendingKey);
      if (pending) {
        localStorage.setItem(pendingKey, pending);
        try {
          const order = await api.order(`ORX-${pending.toUpperCase()}`);
          localStorage.removeItem(pendingKey);
          sessionStorage.removeItem(pendingKey);
          sessionStorage.removeItem(`orionix:welcome-shown:${user.id}:${buyNowSlug ?? "cart"}`);
          if (buyNowSlug) sessionStorage.removeItem("orionix:buy-now");
          router.replace(`/orders/${encodeURIComponent(order.orderNumber)}`);
          return;
        } catch (err) {
          if (!(err instanceof ApiError && err.status === 404)) throw err;
        }
      }
      const [saved, currentCart] = await Promise.all([api.addresses(), buyNowSlug ? api.product(buyNowSlug).then((product) => ({ items: [{ product, quantity: 1, lineTotalPaise: product.pricePaise, available: product.stock > 0 }], subtotalPaise: product.pricePaise })) : api.cart()]);
      const addressKey = `orionix:checkout-address:${user.id}:${buyNowSlug ?? "cart"}`;
      const savedId = sessionStorage.getItem(addressKey);
      const selected = saved.find(address => address.id === savedId);
      if (paymentPage && (!selected || !sessionStorage.getItem(`${addressKey}:review`))) {
        router.replace(`/checkout${buyNowSlug ? `?buyNow=${encodeURIComponent(buyNowSlug)}` : ""}`);
        return;
      }
      setAddresses(saved); setSelectedId(selected?.id ?? saved[0]?.id ?? ""); setCart(currentCart);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not load checkout."); }
    finally { setStatus(""); }
  }, [router, user, modeReady, buyNowSlug, paymentPage]);

  useEffect(() => { if (user && !mergeError) void load(); }, [user, mergeError, load]);

  useEffect(() => {
    const selected = addresses.find((address) => address.id === selectedId);
    if (!selected || !user?.email || !cart?.items.length || showForm) return;
    let active = true;
    setChecking(true); setError(""); setPreview(null);
    api.previewCheckout(selected, user.email, buyNowSlug ? cart.items[0].product.id : undefined)
      .then((result) => { if (active) setPreview(result); })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : "Could not review checkout."); })
      .finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, [addresses, selectedId, user?.email, cart, showForm, reviewVersion, buyNowSlug]);

  useEffect(() => {
    if (!user || !preview?.orderPlacementEnabled || preview.discountPaise <= 0 || welcomeShown.current) return;
    const key = `orionix:welcome-shown:${user.id}:${buyNowSlug ?? "cart"}`;
    welcomeShown.current = true;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch { /* Fall back to showing once while this page remains mounted. */ }
    setShowWelcome(true);
  }, [preview, user, buyNowSlug]);

  useEffect(() => {
    if (!paymentPage || !user || !selectedId || !preview || checking) return;
    const key = `orionix:checkout-address:${user.id}:${buyNowSlug ?? "cart"}:review`;
    if (sessionStorage.getItem(key) !== reviewSignature(selectedId, preview)) {
      setPaymentReviewValid(false);
      sessionStorage.removeItem(key);
      router.replace(`/checkout${buyNowSlug ? `?buyNow=${encodeURIComponent(buyNowSlug)}` : ""}`);
      return;
    }
    setPaymentReviewValid(true);
  }, [paymentPage, user, selectedId, preview, checking, buyNowSlug, router]);

  async function placeOrder() {
    if (!paymentReviewValid || !preview?.orderPlacementEnabled || !selectedId || busy || checking) return;
    setBusy(true); setError(""); setOrderUncertain(false);
    try {
      if (!user) return;
      const pendingKey = `orionix:pending-${paymentMethod === "COD" ? "cod" : "phonepe"}:${user.id}${buyNowSlug ? `:buy:${buyNowSlug}` : ""}`;
      const requestId = localStorage.getItem(pendingKey) || sessionStorage.getItem(pendingKey) || crypto.randomUUID();
      localStorage.setItem(pendingKey, requestId);
      const items = preview.items.map((item) => ({ productId: item.product.id, quantity: item.quantity, pricePaise: item.product.pricePaise }));
      if (paymentMethod === "ONLINE") {
        const result = await api.startPhonepe(selectedId, requestId, items, Boolean(buyNowSlug));
        localStorage.setItem(`orionix:phonepe-key:${result.orderNumber}`, pendingKey);
        if (result.redirectUrl) { window.location.assign(result.redirectUrl); return; }
        if (result.status === "PAID" || result.status === "FAILED") {
          router.replace(`/payment/phonepe/return?order=${encodeURIComponent(result.orderNumber)}`); return;
        }
        throw new Error("Check your payment in My orders before retrying.");
      }
      const order = await api.placeCodOrder(selectedId, requestId, items, Boolean(buyNowSlug));
      localStorage.removeItem(pendingKey);
      sessionStorage.removeItem(pendingKey);
      sessionStorage.removeItem(`orionix:welcome-shown:${user.id}:${buyNowSlug ?? "cart"}`);
      if (buyNowSlug) sessionStorage.removeItem("orionix:buy-now");
      router.replace(`/orders/${encodeURIComponent(order.orderNumber)}`);
    } catch (err) {
      const uncertain = !(err instanceof ApiError) || err.status >= 500;
      setOrderUncertain(uncertain);
      setError(uncertain ? "We couldn't confirm whether your order was placed. Check My orders before retrying." : err.message);
      setPreview(null);
    } finally { setBusy(false); }
  }

  function reviewPayment() {
    if (!user || !preview?.orderPlacementEnabled || !selectedId || checking || busy || confirmedReview !== reviewSignature(selectedId, preview)) return;
    sessionStorage.setItem(`orionix:checkout-address:${user.id}:${buyNowSlug ?? "cart"}`, selectedId);
    sessionStorage.setItem(`orionix:checkout-address:${user.id}:${buyNowSlug ?? "cart"}:review`, reviewSignature(selectedId, preview));
    router.push(`/checkout/payment${buyNowSlug ? `?buyNow=${encodeURIComponent(buyNowSlug)}` : ""}`);
  }

  const checkoutBack = <Link className="checkout-back checkout-back-top" href={buyNowSlug ? `/shop/${encodeURIComponent(buyNowSlug)}` : "/cart"} onClick={() => sessionStorage.removeItem("orionix:buy-now")}><ArrowLeft size={16} aria-hidden="true" /> {buyNowSlug ? "Back to product" : "Back to your bag"}</Link>;

  if (loading) return <main className="container checkout-page"><p role="status">Checking your account...</p></main>;
  if (authError) return <main className="container checkout-page"><div className="checkout-panel"><p role="alert">{authError}</p><button className="checkout-secondary" onClick={() => void refresh()}>Try again</button></div></main>;
  if (!user) return <main className="container checkout-page">{checkoutBack}<div className="checkout-signin"><span className="checkout-icon"><ShoppingBag size={24} /></span><h1>Sign in to continue</h1><p>Create an account or sign in before checkout. Your guest bag will be merged into your account when possible.</p><div className="checkout-actions"><Link className="checkout-primary" href="/login?next=checkout">Sign in</Link><Link className="checkout-secondary" href="/signup?next=checkout">Create account</Link></div></div></main>;
  if (user.role === "ADMIN") return <main className="container checkout-page"><div className="checkout-panel"><h1>Admin account</h1><p>Checkout is available to customer accounts.</p><Link className="checkout-secondary" href="/admin">Go to admin dashboard</Link></div></main>;
  if (!user.emailVerifiedAt) return <main className="container checkout-page"><div className="checkout-panel"><h1>Verify your email</h1><p>Verify your email address before placing an order. Your bag is saved.</p><Link className="checkout-secondary" href="/account">Go to your account</Link></div></main>;
  if (mergeError) return <main className="container checkout-page"><div className="checkout-panel"><h1>Check your guest bag</h1><p>Your guest bag could not be merged: {mergeError}</p><p>Visit your account to retry the merge before continuing.</p><Link className="checkout-secondary" href="/account">Go to account</Link></div></main>;

  const selectedAddress = addresses.find((address) => address.id === selectedId);

  if (paymentPage) return <main className="container checkout-page payment-page">
    <Link className="checkout-back checkout-back-top" href={`/checkout${buyNowSlug ? `?buyNow=${encodeURIComponent(buyNowSlug)}` : ""}`}><ArrowLeft size={16} aria-hidden="true" /> Back to review</Link>
    <section className="payment-shell">
      <header className="payment-header"><div><span className="section-kicker">ORIONIX CHECKOUT</span><h1>Complete payment</h1></div><span className="payment-secure"><LockKeyhole size={15} /> Secure checkout</span></header>
      {status && <p role="status">{status}</p>}
      {error && <div className="checkout-error" role="alert">{error} {orderUncertain && <Link href="/orders">View my orders</Link>} {!orderUncertain && <button onClick={() => { void load(); setReviewVersion(v => v + 1); }}>Try again</button>}</div>}
      {cart && !cart.items.length && <p>Your bag is empty. <Link href="/shop">Explore products</Link></p>}
      {!!cart?.items.length && <div className="payment-layout">
        <fieldset className="payment-methods"><legend>Payment method</legend>
          <label className={`payment-option ${paymentMethod === "COD" ? "active" : ""}`}><input type="radio" name="payment" checked={paymentMethod === "COD"} disabled={busy} onChange={() => setPaymentMethod("COD")} /><Banknote size={22} /><span><strong>Cash on delivery</strong><small>Pay when your order arrives</small></span></label>
          <label className={`payment-option ${paymentMethod === "ONLINE" ? "active" : ""} ${!preview?.onlineAvailable ? "unavailable" : ""}`}><input type="radio" name="payment" checked={paymentMethod === "ONLINE"} disabled={busy || !preview?.onlineAvailable} onChange={() => setPaymentMethod("ONLINE")} /><Smartphone size={22} /><span><strong>PhonePe online payment</strong><small>{preview?.onlineAvailable ? "Continue to PhonePe for UPI and supported payment methods" : "Currently unavailable"}</small></span></label>
        </fieldset>
        <div className="payment-detail"><span className="payment-detail-icon">{paymentMethod === "COD" ? <Banknote size={32} /> : <CreditCard size={32} />}</span><h2>{paymentMethod === "COD" ? "Cash on delivery" : "Pay securely with PhonePe"}</h2><p>{paymentMethod === "COD" ? "Place your order now and pay when it is delivered." : "You’ll be redirected to PhonePe to choose an available payment method and complete payment."}</p><div className="payment-address"><MapPin size={18} /><span><strong>Delivering to</strong><small>{selectedAddress?.fullName ?? "Select an address in review"}</small></span></div></div>
        <aside className="payment-summary"><h2>Price details</h2>
          <div className="checkout-line"><span>Original price</span><strong>{formatPrice((preview?.subtotalPaise ?? cart.subtotalPaise) + productSavings(preview?.items ?? cart.items))}</strong></div>
          {productSavings(preview?.items ?? cart.items) > 0 && <div className="checkout-line"><span>Product discount</span><strong>− {formatPrice(productSavings(preview?.items ?? cart.items))}</strong></div>}
          {!!preview?.discountPaise && <div className="checkout-line checkout-coupon"><span>Welcome offer</span><strong>− {formatPrice(preview.discountPaise)}</strong></div>}
          <div className="checkout-line"><span>Delivery</span><strong>Free</strong></div>
          <div className="checkout-line checkout-subtotal payment-total"><span>To pay</span><strong>{preview?.totalPaise != null ? formatPrice(preview.totalPaise) : "Checking..."}</strong></div>
          <button className="checkout-place" type="button" onClick={placeOrder} disabled={!paymentReviewValid || !preview?.orderPlacementEnabled || !selectedId || busy || checking || (paymentMethod === "ONLINE" && (!preview.onlineAvailable || (preview.totalPaise ?? 0) < 100))}>{busy ? "Processing..." : paymentMethod === "COD" ? "Place COD order" : "Continue to PhonePe"} <ArrowRight size={16} /></button>
          <p className="payment-security-note"><ShieldCheck size={15} /> Your order is verified before confirmation.</p>
        </aside>
      </div>}
    </section>
  </main>;

  return (
    <main className="container checkout-page">
      {showWelcome && preview && <WelcomeOfferPopup discount={preview.discountPaise} onClose={() => setShowWelcome(false)} />}
      {checkoutBack}
      <div className="checkout-heading"><span className="section-kicker">STEP 1 OF 2</span><h1>Review your order</h1><p>Check your delivery address, items and price before choosing a payment method.</p></div>
      {status && <p role="status">{status}</p>}
      {error && <div className="checkout-error" role="alert">{error} {orderUncertain && <Link href="/orders">View my orders</Link>} {!cart && <button onClick={() => void load()}>Try again</button>} {cart && !orderUncertain && <button onClick={() => { void load(); setReviewVersion((v) => v + 1); }}>Refresh checkout</button>}</div>}
      {cart && !cart.items.length ? <div className="checkout-panel"><h2>Your bag is empty</h2><p>Add something to your bag before checkout.</p><Link className="checkout-secondary" href="/shop">Explore products</Link></div> : cart && (
        <div className="checkout-grid">
          <div className="checkout-content">
            <section className="checkout-panel"><div className="checkout-section-title"><span className="checkout-icon"><MapPin size={20} /></span><div><h2>Delivery address</h2><p>Choose where you’d like your order delivered.</p></div><button type="button" className="checkout-address-change" disabled={busy} onClick={() => addressDialog.current?.showModal()}>{selectedAddress ? "Change" : "Add address"}</button></div>
              {selectedAddress ? <div className="checkout-selected-address"><strong>{selectedAddress.fullName}</strong><p>{selectedAddress.line1}{selectedAddress.line2 ? `, ${selectedAddress.line2}` : ""}, {selectedAddress.city}, {selectedAddress.state} {selectedAddress.postalCode}, {selectedAddress.country}</p><p>{selectedAddress.phone}</p></div> : <p className="checkout-muted">Add a delivery address to continue.</p>}
              <dialog className="address-drawer" ref={addressDialog} aria-labelledby="address-drawer-title" onClose={() => setShowForm(false)}><div className="address-drawer-header"><h2 id="address-drawer-title">Select delivery address</h2><button type="button" aria-label="Close address selector" onClick={() => addressDialog.current?.close()}><X size={22} /></button></div><div className="address-drawer-body">
                {!showForm && <><div className="address-drawer-subhead"><strong>Saved addresses</strong><button type="button" onClick={() => setShowForm(true)}>+ Add new</button></div>{addresses.length === 0 && <p className="checkout-muted">You have no saved addresses yet.</p>}<fieldset className="checkout-addresses"><legend className="sr-only">Choose a delivery address</legend>{addresses.map((address) => <label className={selectedId === address.id ? "checkout-address selected" : "checkout-address"} key={address.id}><input type="radio" name="address" disabled={busy} checked={selectedId === address.id} onChange={() => { setSelectedId(address.id); setPreview(null); addressDialog.current?.close(); }} /><span><strong>{address.fullName}</strong><span>{address.line1}{address.line2 ? `, ${address.line2}` : ""}</span><span>{address.city}, {address.state} {address.postalCode}, {address.country}</span><span>{address.phone}</span></span></label>)}</fieldset></>}
                {showForm && <AddressForm name={user.name} onCancel={() => setShowForm(false)} onSaved={(address) => { setAddresses((previous) => [address, ...previous]); setSelectedId(address.id); setPreview(null); setShowForm(false); addressDialog.current?.close(); }} />}
              </div></dialog>
            </section>
            <section className="checkout-panel"><div className="checkout-section-title"><span className="checkout-icon"><PackageCheck size={20} /></span><div><h2>Items in your order</h2><p>Check the products and quantities below.</p></div></div>
              <div className="checkout-review-items">{(preview?.items ?? cart.items).map(item => <div className="checkout-review-item" key={item.product.id}>
                {item.product.images?.[0] ? <img src={item.product.images[0].url} alt="" /> : <span className="checkout-review-placeholder"><ShoppingBag size={20} /></span>}
                <div><strong>{item.product.name}</strong><small>Quantity {item.quantity}</small></div><strong>{formatPrice(item.lineTotalPaise)}</strong>
              </div>)}</div>
            </section>
            {preview && preview.discountPaise > 0 && <section className="checkout-review-offer"><span aria-hidden="true">🎁</span><div><strong>Welcome offer applied</strong><small>You save {formatPrice(preview.discountPaise)} on this order.</small></div></section>}
          </div>
          <aside className="checkout-panel checkout-summary"><h2>Price details</h2>
            <div className="checkout-line"><span>Original price</span><strong>{formatPrice((preview?.subtotalPaise ?? cart.subtotalPaise) + productSavings(preview?.items ?? cart.items))}</strong></div>
            {productSavings(preview?.items ?? cart.items) > 0 && <div className="checkout-line"><span>Product discount</span><strong>- {formatPrice(productSavings(preview?.items ?? cart.items))}</strong></div>}
            {preview && preview.discountPaise > 0 && <div className="checkout-line checkout-coupon"><span>🎁 Welcome offer applied</span><strong>- {formatPrice(preview.discountPaise)}</strong></div>}
            <div className="checkout-line"><span>Delivery</span><span>Free</span></div>
            <div className="checkout-line checkout-subtotal"><span>Total</span><strong>{preview?.totalPaise != null ? formatPrice(preview.totalPaise) : "Checking..."}</strong></div>
            {preview?.unavailableItems.map((item) => <p className="checkout-error" key={item.productId}>{item.name} is unavailable in the requested quantity. Update your bag.</p>)}
            {preview && !preview.orderPlacementEnabled && <p className="checkout-muted" role="status">Please resolve the issues in your bag before placing your order.</p>}
            {checking && <p className="checkout-muted" role="status">Checking your order...</p>}
            <label className="checkout-review-confirm"><input type="checkbox" checked={!!preview && confirmedReview === reviewSignature(selectedId, preview)} disabled={!preview?.orderPlacementEnabled || !selectedId || checking || showForm} onChange={(event) => setConfirmedReview(event.target.checked && preview ? reviewSignature(selectedId, preview) : "")} /><span>I have reviewed my delivery address, items and total.</span></label>
            <button className="checkout-place" type="button" onClick={reviewPayment} disabled={!preview?.orderPlacementEnabled || !selectedId || busy || checking || showForm || confirmedReview !== reviewSignature(selectedId, preview)}>{checking ? "Checking your order..." : buyNowSlug ? "Buy now" : "Continue to payment"} <ArrowRight size={16} /></button>
          </aside>
        </div>
      )}
    </main>
  );
}
