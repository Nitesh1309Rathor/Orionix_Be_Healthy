"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Headset, LayoutDashboard, LogIn, LogOut, MapPin, Menu, Package, ShoppingBag, UserPlus, UserRound, X } from "lucide-react";
import { api } from "@/lib/api";
import { useStoreCategories } from "@/lib/useStoreCategories";
import { useAuth } from "@/components/auth/AuthProvider";

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const accountRef = useRef<HTMLDetailsElement>(null);
  const mobileMenuRef = useRef<HTMLElement>(null);
  const mobileToggleRef = useRef<HTMLButtonElement>(null);
  const { user, loading, error, signOut } = useAuth();
  const [count, setCount] = useState<number | null>(null);
  const [signOutError, setSignOutError] = useState("");
  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (!(event.target instanceof Node)) return;
      if (accountRef.current?.open && !accountRef.current.contains(event.target)) accountRef.current.open = false;
      if (!mobileMenuRef.current?.contains(event.target) && !mobileToggleRef.current?.contains(event.target)) setMenuOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (accountRef.current?.open) {
        accountRef.current.open = false;
        accountRef.current.querySelector("summary")?.focus();
      }
      setMenuOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => { document.removeEventListener("pointerdown", closeOutside); document.removeEventListener("keydown", closeOnEscape); };
  }, []);
  useEffect(() => {
    if (loading || error || user?.role === "ADMIN") { setCount(null); return; }
    let active = true;
    let version = 0;
    async function updateCount() {
      const current = ++version;
      try { const cart = await api.cart(); if (active && current === version) setCount(cart.items.reduce((total, item) => total + item.quantity, 0)); }
      catch { if (active && current === version) setCount(null); }
    }
    void updateCount();
    window.addEventListener("orionix:cart-changed", updateCount);
    return () => { active = false; window.removeEventListener("orionix:cart-changed", updateCount); };
  }, [user, loading, error]);
  const categories = useStoreCategories();
  const links = [
    { label: "Shop all", href: "/shop" },
    ...categories.map(({ name, slug }) => ({
      label: name,
      href: `/shop?category=${encodeURIComponent(slug)}`,
    })),
  ];

  return (
    <header className="site-header">
      <div className="announcement">
        Everyday personal care Ã‚Â· Explore the Orionix collection
      </div>
      <div className="nav-background">
        <div className="nav-wrap container">
          <Link href="/" className="wordmark" aria-label="Orionix home">
            <img src="/reference/orionix-wordmark.svg" alt="Orionix" />
          </Link>
          <nav className="desktop-nav" aria-label="Main navigation">
            {links.map((link) => (
              <Link key={link.label} href={link.href}>
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="nav-actions">
            <details ref={accountRef} className="account-menu">
              <summary className="nav-account" aria-label="Open account menu"><UserRound size={18} /><span>{user?.name || (loading || error ? "Account" : "Sign in")}</span><ChevronDown size={14} /></summary>
              <div className="account-menu-panel" onClick={(event) => { if ((event.target as HTMLElement).closest("a")) event.currentTarget.closest("details")?.removeAttribute("open"); }}>
                <strong>Your account</strong>
                {user ? <><Link href="/account"><UserRound size={17} aria-hidden="true" /> My profile</Link>{user.role === "ADMIN" ? <Link href="/admin"><LayoutDashboard size={17} aria-hidden="true" /> Admin dashboard</Link> : <><Link href="/account#addresses"><MapPin size={17} aria-hidden="true" /> Saved addresses</Link><Link href="/orders"><Package size={17} aria-hidden="true" /> My orders</Link></>}<button type="button" onClick={() => void signOut().then(() => { if (accountRef.current) accountRef.current.open = false; setSignOutError(""); }).catch(() => setSignOutError("Could not sign out. Try again."))}><LogOut size={17} aria-hidden="true" /> Sign out</button>{signOutError && <p role="alert">{signOutError}</p>}</> : <><Link href="/login"><LogIn size={17} aria-hidden="true" /> Sign in</Link><Link href="/signup"><UserPlus size={17} aria-hidden="true" /> Create account</Link></>}
                <Link href="/help-support" className="account-support-link"><Headset size={17} aria-hidden="true" /> Help & support</Link>
              </div>
            </details>
            {user?.role !== "ADMIN" && !loading && !error && <><Link href="/cart" className="nav-shop">
              <span className="bag-icon"><ShoppingBag size={17} />{count !== null && count > 0 && <span className="bag-badge">{count}</span>}</span> View bag
            </Link>
            <Link href="/cart" className="mobile-bag" aria-label={count === null ? "Shopping bag" : `Shopping bag, ${count} items`}>
              <span className="bag-icon"><ShoppingBag size={21} />{count !== null && count > 0 && <span className="bag-badge">{count}</span>}</span>
            </Link></>}
            <button
              ref={mobileToggleRef}
              className="mobile-toggle"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
            >
              {menuOpen ? <X size={23} /> : <Menu size={23} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav
            ref={mobileMenuRef}
            id="mobile-menu"
            className="mobile-nav"
            aria-label="Mobile navigation"
          >
            {links.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                onClick={() => setMenuOpen(false)}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </header>
  );
}
