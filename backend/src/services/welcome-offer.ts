/** The welcome offer is applied once per order, up to the order subtotal. */
export function welcomeDiscountPaise(subtotalPaise: number) {
  return Math.max(0, Math.min(5000, subtotalPaise));
}
