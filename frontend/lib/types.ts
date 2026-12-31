export type AuthUser = {
  id: string;
  name: string;
  email: string;
  emailVerifiedAt: string | null;
  role: "CUSTOMER" | "ADMIN";
};

export type Category = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
};

export type CustomerReview = {
  id: string;
  sampleKey?: string | null;
  authorName: string;
  body: string;
  rating: number;
  photoUrl: string | null;
  productName: string | null;
  reviewedAt: string;
  published?: boolean;
};

export type ReviewInput = Omit<CustomerReview, "id" | "published" | "sampleKey"> & { published: boolean };

export type Product = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  pricePaise: number;
  compareAtPaise: number | null;
  features: string[];
  goodFor: string[];
  safetyNote: string | null;
  stock: number;
  packDetails: string | null;
  brand: string | null;
  usage: string | null;
  ingredients: string | null;
  countryOfOrigin: string | null;
  images: { id: string; url: string; altText: string | null }[];
  category: Category | null;
};

export type Cart = {
  items: {
    product: Pick<Product, "id" | "name" | "slug" | "pricePaise" | "stock"> & {
      packDetails?: string | null;
      compareAtPaise?: number | null;
      images?: { url: string; altText: string | null }[];
    };
    quantity: number;
    lineTotalPaise: number;
    available: boolean;
  }[];
  subtotalPaise: number;
};

export type AdminProduct = Product & {
  isActive: boolean;
  sku: string | null;
};

export type AdminProductInput = {
  name: string;
  slug: string;
  description: string | null;
  pricePaise: number;
  compareAtPaise: number | null;
  stock: number;
  isActive: boolean;
  categoryId: string | null;
  sku: string | null;
  brand: string | null;
  packDetails: string | null;
  features: string[];
  goodFor: string[];
  usage: string | null;
  ingredients: string | null;
  countryOfOrigin: string | null;
  safetyNote: string | null;
  images?: { url: string; altText: string | null; position: number }[];
};

export type AddressInput = {
  fullName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
};

export type Address = AddressInput & { id: string };

export type CheckoutPreview = {
  onlineAvailable: boolean;
  items: Cart["items"];
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number | null;
  totalPaise: number | null;
  orderPlacementEnabled: boolean;
  issues: string[];
  unavailableItems: { productId: string; name: string; reason: string }[];
};

export type OrderStatus = "PENDING" | "CONFIRMED" | "PROCESSING" | "SHIPPED" | "DELIVERED" | "CANCELLED" | "RETURNED";
export type Parcel = { weightKg: number; lengthCm: number; breadthCm: number; heightCm: number };
export type ShippingJob = Partial<Parcel> & {
  state: string; failedStep: string | null; error: string | null; awb: string | null;
  courier: string | null; trackingStatus: string | null; trackingCode: number | null; pickupDate: string | null;
  shipmentId?: string | null;
  providerOrderId?: string | null;
};
export type Order = {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: "COD" | "ONLINE";
  createdAt: string;
  customerName: string;
  email: string | null;
  phone: string;
  shippingLine1: string;
  shippingLine2: string | null;
  shippingCity: string;
  shippingState: string;
  shippingPostalCode: string;
  shippingCountry: string;
  subtotalPaise: number;
  discountPaise: number;
  shippingPaise: number;
  totalPaise: number;
  items: { id: string; productName: string; unitPricePaise: number; quantity: number; product?: { images: { url: string }[] } | null }[];
  payments: { id: string; status: string; method: string; recoveryReason?: string | null }[];
  shippingJob?: ShippingJob | null;
};

