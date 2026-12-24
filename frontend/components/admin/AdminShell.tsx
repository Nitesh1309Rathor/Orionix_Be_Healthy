"use client";

import Link from "next/link";
import { ArrowLeft, ChevronRight, LayoutDashboard, MessageSquare, Package, Printer, ShoppingCart, Tags } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AuthUser } from "@/lib/types";

export type AdminTab = "overview" | "products" | "categories" | "orders" | "printable" | "reviews";

const navigation = [
  { id: "overview" as const, label: "Overview", icon: LayoutDashboard },
  { id: "products" as const, label: "Products", icon: Package },
  { id: "orders" as const, label: "Orders", icon: ShoppingCart },
  { id: "printable" as const, label: "Delivery slips", icon: Printer },
  { id: "categories" as const, label: "Categories", icon: Tags },
  { id: "reviews" as const, label: "Reviews", icon: MessageSquare },
];

export function AdminShell({
  user,
  tab,
  onTabChange,
  children,
}: {
  user: AuthUser;
  tab: AdminTab;
  onTabChange: (tab: AdminTab) => void;
  children: React.ReactNode;
}) {
  return (
    <main className="dashboard-shell">
      <aside className="dashboard-sidebar">
        <Link href="/admin" className="dashboard-brand">
          <span>O</span>
          <div>
            <strong>ORIONIX</strong>
            <small>STORE ADMIN</small>
          </div>
        </Link>
        <p className="dashboard-nav-label">MANAGEMENT</p>
        <nav className="dashboard-nav" aria-label="Admin sections">
          {navigation.map((item) => (
            <Button
              type="button"
              key={item.id}
              variant="ghost"
              className={tab === item.id ? "dashboard-nav-item active" : "dashboard-nav-item"}
              aria-current={tab === item.id ? "page" : undefined}
              onClick={() => onTabChange(item.id)}
            >
              <item.icon size={18} />
              {item.label}
            </Button>
          ))}
        </nav>
        <div className="dashboard-sidebar-footer">
          <Link href="/shop">
            <ArrowLeft size={16} /> Back to storefront
          </Link>
          <span>Signed in as {user.name}</span>
        </div>
      </aside>
      <div className="dashboard-main">
        <header className="dashboard-topbar">
          <div>
            <span>ORIONIX / ADMIN</span>
            <strong>{navigation.find((item) => item.id === tab)?.label}</strong>
          </div>
          <Link href="/account" className="dashboard-account" aria-label="View your account">
            <span className="dashboard-account-avatar" aria-hidden="true">
              {user.name.trim().charAt(0).toUpperCase() || "A"}
            </span>
            <span className="dashboard-account-details">
              <strong>{user.name}</strong>
              <small>Administrator</small>
            </span>
            <ChevronRight className="dashboard-account-chevron" size={15} aria-hidden="true" />
          </Link>
        </header>
        <div className="dashboard-content">{children}</div>
      </div>
    </main>
  );
}
