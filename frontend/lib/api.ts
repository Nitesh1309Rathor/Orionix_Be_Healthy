import type { Address, AddressInput, AdminProduct, AdminProductInput, AuthUser, Cart, Category, CheckoutPreview, CustomerReview, Order, OrderStatus, Product, ReviewInput } from "@/lib/types";
import type { Parcel } from "@/lib/types";

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...options?.headers },
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new ApiError(data?.message || "Unable to load data. Please try again.", response.status);
  }
  const data = await response.json() as T;
  if (typeof window !== "undefined" && options?.method && options.method !== "GET" && (path.startsWith("/cart") || path === "/orders" || path.startsWith("/auth/"))) {
    window.dispatchEvent(new Event("orionix:cart-changed"));
  }
  return data;
}

export async function uploadProductImage(file: File): Promise<string> {
  return uploadAdminImage(file, '/api/admin/product-images');
}

export async function uploadReviewImage(file: File): Promise<string> {
  return uploadAdminImage(file, '/api/admin/review-images');
}

async function uploadAdminImage(file: File, endpoint: string): Promise<string> {
  const response = await fetch(endpoint, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': file.type },
    body: file,
  });
  const data = await response.json().catch(() => null) as { url?: string; message?: string } | null;
  if (!response.ok || !data?.url) throw new Error(data?.message || 'Image upload failed. Please try again.');
  return data.url;
}

export const api = {
  reviews: (page = 1, limit = 12) => request<{ reviews: CustomerReview[]; total: number; page: number; limit: number }>(`/reviews?page=${page}&limit=${limit}`, { cache: "no-store" }),
  adminReviews: () => request<CustomerReview[]>("/admin/reviews", { cache: "no-store" }),
  saveReview: (data: ReviewInput, id?: string) => request<CustomerReview>(`/admin/reviews${id ? `/${encodeURIComponent(id)}` : ""}`, { method: id ? "PATCH" : "POST", body: JSON.stringify(data) }),
  deleteReview: (id: string) => request<{ message: string }>(`/admin/reviews/${encodeURIComponent(id)}`, { method: "DELETE" }),
  orders: () => request<Order[]>("/orders", { cache: "no-store" }),
  order: (orderNumber: string) => request<Order>(`/orders/${encodeURIComponent(orderNumber)}`, { cache: "no-store" }),
  cancelOrder: (orderNumber: string) => request<Order>(`/orders/${encodeURIComponent(orderNumber)}/cancel`, { method: "POST" }),
  placeCodOrder: (addressId: string, requestId: string, items: { productId: string; quantity: number; pricePaise: number }[], buyNow = false) => request<Order>("/orders", { method: "POST", body: JSON.stringify({ addressId, requestId, items, ...(buyNow ? { buyNow: true } : {}) }) }),
  startPhonepe: (addressId: string, requestId: string, items: { productId: string; quantity: number; pricePaise: number }[], buyNow = false) =>
    request<{ orderNumber: string; status: string; redirectUrl?: string }>("/payments/phonepe/start", { method: "POST", body: JSON.stringify({ addressId, requestId, items, ...(buyNow ? { buyNow: true } : {}) }) }),
  verifyPhonepe: (orderNumber: string) => request<{ orderNumber: string; status: string }>(`/payments/phonepe/${encodeURIComponent(orderNumber)}/verify`, { method: "POST" }),
  resumePhonepe: (orderNumber: string) => request<{ orderNumber: string; status: string; redirectUrl?: string }>(`/payments/phonepe/${encodeURIComponent(orderNumber)}/resume`, { method: "POST" }),
  adminOrders: () => request<Order[]>("/admin/orders", { cache: "no-store" }),
  adminOrderNotifications: () => request<{ pendingOrders: number; emailConfigured: boolean; emailNeedsReview: number; emailRetrying: number }>("/admin/order-notifications/summary", { cache: "no-store" }),
  updateOrderStatus: (number: string, status: OrderStatus, parcel?: Parcel) => request<Order>(`/admin/orders/${encodeURIComponent(number)}/status`, { method: "PATCH", body: JSON.stringify({ status, parcel }) }),
  shippingConfig: () => request<{ enabled: boolean }>("/admin/shipping/config", { cache: "no-store" }),
  bookShipping: (number: string, parcel: Parcel) => request<Order>(`/admin/orders/${encodeURIComponent(number)}/shipping`, { method: "POST", body: JSON.stringify(parcel) }),
  retryShipping: (number: string) => request<Order>(`/admin/orders/${encodeURIComponent(number)}/shipping/retry`, { method: "POST" }),
  syncShippingCancellation: (number: string) => request<Order>(`/admin/orders/${encodeURIComponent(number)}/shipping/sync-cancellation`, { method: "POST" }),
  reconcileShipping: (number: string, awb: string, pickupRequested: boolean) => request<Order>(`/admin/orders/${encodeURIComponent(number)}/shipping/reconcile`, { method: "POST", body: JSON.stringify({ awb, pickupRequested }) }),
  collectCodPayment: (number: string) => request<Order>(`/admin/orders/${encodeURIComponent(number)}/payment`, { method: "PATCH", body: JSON.stringify({ status: "PAID" }) }),
  recheckPhonepe: (number: string) => request<Order>(`/admin/orders/${encodeURIComponent(number)}/payment/recheck`, { method: "POST" }),
  releaseReviewedPhonepe: (number: string) => request<Order>(`/admin/orders/${encodeURIComponent(number)}/payment/release-reviewed`, { method: "POST", body: JSON.stringify({ verifiedNoPayment: true, confirmationOrderNumber: number }) }),
  adminProducts: () => request<AdminProduct[]>("/admin/products", { cache: "no-store" }),
  createAdminProduct: (data: AdminProductInput) => request<AdminProduct>("/admin/products", { method: "POST", body: JSON.stringify(data) }),
  updateAdminProduct: (slug: string, data: Partial<AdminProductInput>) => request<AdminProduct>(`/admin/products/${encodeURIComponent(slug)}`, { method: "PATCH", body: JSON.stringify(data) }),
  createAdminCategory: (data: { name: string; slug: string; description: string | null }) => request<Category>("/admin/categories", { method: "POST", body: JSON.stringify(data) }),
  updateAdminCategory: (slug: string, data: { name: string; slug: string; description: string | null }) => request<Category>(`/admin/categories/${encodeURIComponent(slug)}`, { method: "PATCH", body: JSON.stringify(data) }),
  signup: (name: string, email: string, password: string) =>
    request<{ user: AuthUser; verificationEmailSent: boolean }>("/auth/signup", { method: "POST", body: JSON.stringify({ name, email, password }) }),
  verifyEmail: (token: string) => request<{ message: string }>("/auth/verify-email", { method: "POST", body: JSON.stringify({ token }) }),
  verifyEmailOtp: (code: string) => request<{ message: string }>("/auth/verify-email-otp", { method: "POST", body: JSON.stringify({ code }) }),
  resendVerification: () => request<{ message: string }>("/auth/verification-email", { method: "POST" }),
  changeUnverifiedEmail: (email: string, password: string) => request<{ user: AuthUser; verificationEmailSent: boolean }>("/auth/unverified-email", { method: "PATCH", body: JSON.stringify({ email, password }) }),
  changeName: (name: string) => request<{ user: AuthUser }>("/auth/profile", { method: "PATCH", body: JSON.stringify({ name }) }),
  login: (email: string, password: string) =>
    request<{ user: AuthUser }>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  forgotPassword: (email: string) => request<{ message: string }>("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) }),
  resetPassword: (token: string, password: string) => request<{ message: string }>("/auth/reset-password", { method: "POST", body: JSON.stringify({ token, password }) }),
  me: () => request<{ user: AuthUser }>("/auth/me"),
  logout: () => request<{ message: string }>("/auth/logout", { method: "POST" }),
  mergeCart: () => request<{ merged: boolean; cart: Cart }>("/cart/merge", { method: "POST" }),
  categories: () => request<Category[]>("/categories"),
  products: (query = "") =>
    request<{
      products: Product[];
      pagination: { page: number; total: number; limit: number };
    }>(`/products${query}`, { cache: "no-store" }),
  product: (slug: string) => request<Product>(`/products/${encodeURIComponent(slug)}`, { cache: "no-store" }),
  addresses: () => request<Address[]>("/addresses"),
  createAddress: (address: AddressInput) => request<Address>("/addresses", { method: "POST", body: JSON.stringify(address) }),
  previewCheckout: (address: Address, email: string, buyNowProductId?: string) => request<CheckoutPreview>("/checkout/preview", {
    method: "POST",
    body: JSON.stringify({
      paymentMethod: "COD",
        ...(buyNowProductId ? { buyNowProductId } : {}),
      customer: { name: address.fullName, phone: address.phone, email },
      address: { line1: address.line1, line2: address.line2 || "", city: address.city, state: address.state, postalCode: address.postalCode, country: address.country },
    }),
  }),
  cart: () => request<Cart>("/cart"),
  addToCart: (productId: string, quantity: number) =>
    request<Cart>("/cart/items", {
      method: "POST",
      body: JSON.stringify({ productId, quantity }),
    }),
  updateCart: (productId: string, quantity: number) =>
    request<Cart>(`/cart/items/${encodeURIComponent(productId)}`, {
      method: "PATCH",
      body: JSON.stringify({ quantity }),
    }),
  removeFromCart: (productId: string) =>
    request<Cart>(`/cart/items/${encodeURIComponent(productId)}`, {
      method: "DELETE",
    }),
};

export function formatPrice(paise: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

// The API limits each response to 50 products. Combine pages for the shop view.
export async function getAllProducts(): Promise<Product[]> {
  const products = new Map<string, Product>();
  const limit = 50;
  let page = 1;

  while (true) {
    const result = await api.products(`?page=${page}&limit=${limit}`);
    for (const product of result.products) products.set(product.id, product);
    if (result.products.length < limit || page * limit >= result.pagination.total) break;
    page += 1;
  }

  return [...products.values()];
}
