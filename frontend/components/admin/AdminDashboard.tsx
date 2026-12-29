"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthProvider";
import { AdminShell, type AdminTab } from "@/components/admin/AdminShell";
import { AdminOverview } from "@/components/admin/AdminOverview";
import { AdminProducts } from "@/components/admin/AdminProducts";
import { AdminOrders } from "@/components/admin/AdminOrders";
import { AdminReviews } from "@/components/admin/AdminReviews";
import { AdminDeliverySlips } from "@/components/admin/AdminDeliverySlips";
import { AdminCategories } from "@/components/admin/AdminCategories";
import { CategoryForm } from "@/components/admin/CategoryForm";
import { ProductForm } from "@/components/admin/ProductForm";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { api } from "@/lib/api";
import type { AdminProduct, Category } from "@/lib/types";

export function AdminDashboard() {
  const { user, loading, error: authError, refresh } = useAuth();
  const [tab, setTab] = useState<AdminTab>("overview");
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [status, setStatus] = useState("Loading dashboard...");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [productForm, setProductForm] = useState<AdminProduct | "new" | null>(null);
  const [categoryForm, setCategoryForm] = useState<Category | "new" | null>(null);
  const [orderAlerts, setOrderAlerts] = useState<{ pendingOrders: number; emailConfigured: boolean; emailNeedsReview: number; emailRetrying: number } | null>(null);
  const [orderAlertsError, setOrderAlertsError] = useState(false);

  const load = useCallback(async () => {
    setStatus("Loading dashboard...");
    try {
      const [items, groups] = await Promise.all([api.adminProducts(), api.categories()]);
      setProducts(items);
      setCategories(groups);
      setStatus("");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not load dashboard.");
    }
  }, []);

  useEffect(() => {
    if (user?.role === "ADMIN") void load();
  }, [user, load]);

  useEffect(() => {
    if (user?.role !== "ADMIN") return;
    let active = true;
    let inFlight = false;
    async function refreshOrderAlerts() {
      if (inFlight || document.hidden) return;
      inFlight = true;
      try {
        const summary = await api.adminOrderNotifications();
        if (active) { setOrderAlerts(summary); setOrderAlertsError(false); }
      } catch { if (active) setOrderAlertsError(true); }
      finally { inFlight = false; }
    }
    void refreshOrderAlerts();
    const timer = window.setInterval(() => void refreshOrderAlerts(), 10000);
    const onVisibility = () => { if (!document.hidden) void refreshOrderAlerts(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisibility); };
  }, [user]);

  useEffect(() => {
    if (user?.role !== "ADMIN" || status || productForm || categoryForm || tab === "orders") return;
    let active = true;
    let inFlight = false;
    async function refreshInventory() {
      if (inFlight || document.hidden) return;
      inFlight = true;
      try {
        const [items, groups] = await Promise.all([api.adminProducts(), api.categories()]);
        if (active) { setProducts(items); setCategories(groups); }
      } catch { /* Keep the existing view until the next refresh. */ }
      finally { inFlight = false; }
    }
    const timer = window.setInterval(() => void refreshInventory(), 20000);
    const onVisibility = () => { if (!document.hidden) void refreshInventory(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisibility); };
  }, [user, status, tab, productForm, categoryForm]);

  async function saved(kind: "product" | "category") {
    setProductForm(null);
    setCategoryForm(null);
    if (kind === "category") window.dispatchEvent(new Event("orionix:categories-changed"));
    setNotice(`${kind === "product" ? "Product" : "Category"} saved.`);
    await load();
  }

  function changeTab(next: AdminTab) {
    setTab(next);
    setProductForm(null);
    setCategoryForm(null);
    setNotice("");
  }

  if (loading)
    return (
      <main className="container admin-page">
        <p role="status">Checking your account...</p>
      </main>
    );
  if (authError)
    return (
      <main className="container admin-page">
        <div className="admin-panel">
          <p role="alert">{authError}</p>
          <button className="admin-secondary" onClick={() => void refresh()}>
            Try again
          </button>
        </div>
      </main>
    );
  if (!user)
    return (
      <main className="container admin-page">
        <div className="admin-panel">
          <h1>Admin dashboard</h1>
          <p>Sign in with an admin account to continue.</p>
          <Link className="admin-primary" href="/login">
            Sign in
          </Link>
        </div>
      </main>
    );
  if (user.role !== "ADMIN")
    return (
      <main className="container admin-page">
        <div className="admin-panel">
          <h1>Admin access required</h1>
          <p>This account does not have admin access.</p>
          <Link className="admin-secondary" href="/account">
            Your account
          </Link>
        </div>
      </main>
    );

  const title = tab === "overview" ? "Store overview" : tab === "products" ? "Products" : tab === "orders" ? "Orders" : tab === "printable" ? "Delivery slips" : tab === "reviews" ? "Reviews" : "Categories";
  const description =
    tab === "overview"
      ? "A quick look at your catalogue and inventory."
      : tab === "products"
        ? "Manage your products, prices and inventory."
        : tab === "orders" ? "Track orders and COD payments." : tab === "printable" ? "Print delivery slips for confirmed orders." : tab === "reviews" ? "Manage customer stories and photos." : "Organize the categories in your store.";

  return (
    <AdminShell user={user} tab={tab} onTabChange={changeTab}>
      <div className="admin-order-alerts" aria-live="polite">
        {!!orderAlerts?.pendingOrders && <button type="button" className="admin-order-alert" onClick={() => changeTab("orders")}>
          <strong>{orderAlerts.pendingOrders} {orderAlerts.pendingOrders === 1 ? "order needs" : "orders need"} confirmation</strong><span>View orders →</span>
        </button>}
        {orderAlerts && !orderAlerts.emailConfigured && <p className="admin-order-alert-warning">New-order email alerts are not configured.</p>}
        {!!orderAlerts?.emailNeedsReview && <p className="admin-order-alert-warning">{orderAlerts.emailNeedsReview} order email {orderAlerts.emailNeedsReview === 1 ? "alert needs" : "alerts need"} review.</p>}
        {!!orderAlerts?.emailRetrying && <p className="admin-order-alert-warning">Some order email alerts could not be sent and will be retried.</p>}
        {orderAlertsError && <p className="admin-order-alert-warning">Could not refresh order alerts. Check your connection.</p>}
      </div>
      <div className="dashboard-heading">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
      </div>
      {notice && (
        <p className="admin-notice" role="status">
          {notice}
        </p>
      )}
      {status ? (
        <Card className="dashboard-panel" role="status">
          <CardContent className="dashboard-loading">
            <p>{status}</p>
            {status !== "Loading dashboard..." && (
              <Button variant="outline" onClick={() => void load()}>
                Retry
              </Button>
            )}
          </CardContent>
        </Card>
      ) : tab === "overview" ? (
        <AdminOverview
          products={products}
          categories={categories}
          onManage={() => changeTab("products")}
          onEdit={(product) => {
            setTab("products");
            setProductForm(product);
          }}
        />
      ) : tab === "products" ? (
        productForm ? (
          <ProductForm
            key={productForm === "new" ? "new" : productForm.id}
            product={productForm === "new" ? null : productForm}
            categories={categories}
            onSaved={() => saved("product")}
            onCancel={() => setProductForm(null)}
          />
        ) : (
          <AdminProducts products={products} query={query} onQueryChange={setQuery} onAdd={() => setProductForm("new")} onEdit={setProductForm} />
        )
      ) : tab === "orders" ? (
        <AdminOrders />
      ) : tab === "printable" ? (
        <AdminDeliverySlips />
      ) : tab === "reviews" ? (
        <AdminReviews />
      ) : categoryForm ? (
        <CategoryForm
          key={categoryForm === "new" ? "new" : categoryForm.id}
          category={categoryForm === "new" ? null : categoryForm}
          onSaved={() => saved("category")}
          onCancel={() => setCategoryForm(null)}
        />
      ) : (
        <AdminCategories products={products} categories={categories} onAdd={() => setCategoryForm("new")} onEdit={setCategoryForm} />
      )}
    </AdminShell>
  );
}
