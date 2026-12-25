import type { Metadata } from "next";
import { StorefrontLayout } from "@/components/layout/StorefrontLayout";
import { AuthProvider } from "@/components/auth/AuthProvider";
import "./globals.css";
import "./styles/base-home.css";
import "./styles/base-shop-cart.css";
import "./styles/base-responsive.css";
import "./reference.css";
import "./styles/reference-home.css";
import "./styles/reference-shop.css";
import "./styles/reference-story.css";
import "./styles/product-detail.css";
import "./styles/product-details-extra.css";
import "./styles/shop-filters.css";
import "./styles/home-range.css";
import "./styles/home-concern.css";
import "./styles/interactions.css";
import "./styles/home-day.css";
import "./styles/home-gallery.css";
import "./styles/cart.css";
import "./styles/checkout.css";
import "./styles/orders.css";
import "./styles/account.css";
import "./styles/admin-forms.css";
import "./styles/admin-dashboard.css";
import "./styles/admin-delivery-slips.css";
import "./styles/information.css";
import "./styles/store-footer.css";
import "./styles/responsive-refinements.css";
import "./styles/customer-reviews.css";

export const metadata: Metadata = {
  title: "Orionix | Everyday care, made simple",
  description: "Discover everyday personal care with Orionix.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body id="top">
        <AuthProvider>
          <StorefrontLayout>{children}</StorefrontLayout>
        </AuthProvider>
      </body>
    </html>
  );
}
