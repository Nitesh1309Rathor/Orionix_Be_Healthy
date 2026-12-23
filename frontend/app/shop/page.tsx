import { Suspense } from "react";
import { ShopPage } from "@/components/shop/ShopPage";

export default function Page() {
  return (
    <Suspense
      fallback={<main className="container section">Loading products...</main>}
    >
      <ShopPage />
    </Suspense>
  );
}
