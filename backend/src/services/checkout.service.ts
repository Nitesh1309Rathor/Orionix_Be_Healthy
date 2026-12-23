import { getCart } from "./cart.service.js";
import type { CartOwner } from "./cart.service.js";

type Cart = Awaited<ReturnType<typeof getCart>>;
type PaymentMethod = "COD" | "ONLINE";

export function buildPreview(cart: Cart, paymentMethod: PaymentMethod) {
  const unavailableItems = cart.items
    .filter((item) => !item.available)
    .map((item) => ({
      productId: item.product.id,
      name: item.product.name,
      reason: item.product.isActive ? "INSUFFICIENT_STOCK" : "INACTIVE_PRODUCT",
    }));

  const issues: string[] = [];
  if (cart.items.length === 0) issues.push("CART_EMPTY");
  if (unavailableItems.length > 0) issues.push("CART_ITEMS_UNAVAILABLE");
  if (cart.subtotalPaise > 2147483647) issues.push("CART_TOTAL_TOO_LARGE");

  if (paymentMethod === "ONLINE") issues.push("ONLINE_PAYMENT_NOT_CONFIGURED");

  return {
    currency: "INR",
    paymentMethod,
    items: cart.items,
    subtotalPaise: cart.subtotalPaise,
    shippingPaise: 0,
    discountPaise: 0,
    totalPaise: cart.subtotalPaise,
    orderPlacementEnabled: issues.length === 0,
    issues,
    unavailableItems,
  };
}

export async function previewCheckout(owner: CartOwner, paymentMethod: PaymentMethod) {
  const cart = await getCart(owner);
  return buildPreview(cart, paymentMethod);
}
