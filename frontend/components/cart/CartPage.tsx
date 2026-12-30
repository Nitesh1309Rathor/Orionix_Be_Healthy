"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, MapPin, ShoppingBag, Tag } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { CartItemCard } from "@/components/cart/CartItemCard";
import { AppliedOffer, productSavings } from "@/components/cart/AppliedOffer";
import { buttonVariants } from "@/components/ui/button";
import { api, formatPrice } from "@/lib/api";
import type { Cart } from "@/lib/types";

export function CartPage() {
  const { user, loading, error } = useAuth();
  const [cart, setCart] = useState<Cart | null>(null);
  const [message, setMessage] = useState("Loading your bag...");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (loading || error || user?.role === "ADMIN") return;
    let active = true;
    api.cart().then((data) => { if (active) { setCart(data); setMessage(""); } }).catch((error) => { if (active) setMessage(error instanceof Error ? error.message : "Could not load your bag."); });
    return () => { active = false; };
  }, [user?.id, user?.role, loading, error]);

  async function change(productId: string, quantity: number) {
    if (busy) return;
    setBusy(true); setMessage("");
    try { setCart(quantity === 0 ? await api.removeFromCart(productId) : await api.updateCart(productId, quantity)); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not update your bag."); }
    finally { setBusy(false); }
  }

  if (loading) return <main className="container cart-page"><p role="status">Checking your account...</p></main>;
  if (error) return <main className="container cart-page"><p role="alert">{error}</p></main>;
  if (user?.role === "ADMIN") return <main className="container cart-page"><div className="empty-panel"><h1>Admin account</h1><p>Shopping bags are available to customer accounts.</p><Link className="checkout-secondary" href="/admin">Go to admin dashboard</Link></div></main>;
  const count = cart?.items.reduce((total, item) => total + item.quantity, 0) ?? 0;
  const originalTotal = cart?.items.reduce((total, item) => {
    const original = item.product.compareAtPaise;
    return total + Math.max(item.product.pricePaise, original ?? 0) * item.quantity;
  }, 0) ?? 0;
  const savings = cart ? productSavings(cart.items) : 0;
  const unavailable = cart?.items.some((item) => !item.available) ?? false;

  return (
    <main className="container cart-page bag-page">
      <div className="breadcrumbs"><Link href="/">Home</Link><span>/</span><span>Your bag</span></div>
      <Link href="/shop" className="bag-continue bag-continue-top"><ArrowLeft size={16} aria-hidden="true" /> Continue shopping</Link>
      <div className="bag-heading"><div><span className="section-kicker">YOUR EVERYDAY PICKS</span><h1>Your bag<span className="heading-dot">.</span></h1><p>A little care, picked by you.</p></div>{cart && cart.items.length > 0 && <span className="bag-count">{count} {count === 1 ? "item" : "items"}</span>}</div>
      {message && <div className="empty-panel" role="status">{message}</div>}
      {cart && cart.items.length === 0 && <div className="cart-empty"><ShoppingBag size={33} strokeWidth={1.2} /><h2>Your bag is feeling light.</h2><p>Find something for your everyday routine.</p><Link href="/shop" className={buttonVariants()}>Explore products</Link></div>}
      {cart && cart.items.length > 0 && <div className="bag-layout">
        <div className="bag-main">
          <AppliedOffer savings={savings} />
          <div className="bag-address"><div><MapPin size={19} aria-hidden="true" /><span><strong>Delivery address</strong><small>{user ? "Choose a saved address at checkout" : "Sign in and choose your address at checkout"}</small></span></div><Link href={user ? "/account#addresses" : "/login?next=checkout"}>{user ? "View addresses" : "Sign in"}</Link></div>
          <div className="bag-items-heading"><h2>Items in your bag</h2><span>{count} {count === 1 ? "item" : "items"}</span></div>
          <div className="bag-items">{cart.items.map((item) => <CartItemCard key={item.product.id} item={item} busy={busy} onChange={change} />)}</div>
        </div>
        <aside className="bag-summary"><h2>Price details</h2><div className="bag-summary-content">
          <div className="bag-summary-line"><span>{savings > 0 ? "Original price" : "Items subtotal"} ({count} {count === 1 ? "item" : "items"})</span><span>{formatPrice(savings > 0 ? originalTotal : cart.subtotalPaise)}</span></div>
          {savings > 0 && <div className="bag-summary-line bag-discount"><span>Discount</span><span>− {formatPrice(savings)}</span></div>}
          <div className="bag-summary-line"><span>Delivery</span><span className="bag-free">Free</span></div>
          <div className="bag-summary-line bag-summary-total"><strong>Total amount</strong><strong>{formatPrice(cart.subtotalPaise)}</strong></div>
          {savings > 0 && <div className="bag-savings"><Tag size={16} aria-hidden="true" /> You save {formatPrice(savings)} on these items</div>}
          {unavailable && <p className="bag-summary-warning">Update unavailable items before placing an order.</p>}
          <Link href="/checkout" onClick={() => sessionStorage.removeItem("orionix:buy-now")} className={`${buttonVariants({ size: "lg" })} bag-checkout`}>Continue to checkout</Link>
          <small>Sign in to place your order. Final availability is checked at checkout.</small>
        </div></aside>
      </div>}
    </main>
  );
}
