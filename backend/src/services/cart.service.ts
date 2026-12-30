import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import prisma from "../lib/prisma.js";

export const GUEST_CART_MS = 30 * 24 * 60 * 60 * 1000;

export type CartOwner = { userId: bigint } | { guestToken: string | undefined };

export class CartError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function guestTokenIsValid(token: string | undefined): token is string {
  return Boolean(token && /^[a-f0-9]{64}$/.test(token));
}

function cartWhere(owner: CartOwner): Prisma.CartWhereInput {
  if ("userId" in owner) return { userId: owner.userId };
  if (!guestTokenIsValid(owner.guestToken)) return { id: -1n };
  return { guestTokenHash: hashToken(owner.guestToken), expiresAt: { gt: new Date() } };
}

const cartItems = {
  orderBy: { id: "asc" as const },
  include: {
    product: {
      select: {
        id: true, name: true, slug: true, pricePaise: true, compareAtPaise: true, stock: true, isActive: true, packDetails: true,
        images: { orderBy: { position: "asc" as const }, take: 1, select: { url: true, altText: true } },
      },
    },
  },
};

type CartItemWithProduct = Prisma.CartItemGetPayload<typeof cartItems>;

function formatCart(items: CartItemWithProduct[]) {
  let subtotalPaise = 0;

  const formattedItems = items.map((item) => {
    const lineTotalPaise = item.quantity * item.product.pricePaise;
    subtotalPaise += lineTotalPaise;

    return {
      product: item.product,
      quantity: item.quantity,
      lineTotalPaise,
      available: item.product.isActive && item.product.stock >= item.quantity,
    };
  });

  return { items: formattedItems, subtotalPaise };
}

// Serializable transactions prevent concurrent cart updates from silently overwriting each other.
async function runTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await prisma.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      const retryable = error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === "P2034" || error.code === "P2002");
      if (!retryable || attempt === 2) throw error;
    }
  }
  throw new Error("Cart transaction failed");
}

export async function getCart(owner: CartOwner) {
  const cart = await prisma.cart.findFirst({
    where: cartWhere(owner),
    include: { items: cartItems },
  });
  return formatCart(cart?.items ?? []);
}

export async function getBuyNowProduct(productId: string) {
  const product = await prisma.product.findUnique({ where: { id: BigInt(productId) }, select: cartItems.include.product.select });
  if (!product || !product.isActive) throw new CartError(404, "This product is no longer available.");
  return { items: [{ product, quantity: 1, lineTotalPaise: product.pricePaise, available: product.stock >= 1 }], subtotalPaise: product.pricePaise };
}

export async function addItem(owner: CartOwner, productId: bigint, quantity: number) {
  const newToken = "guestToken" in owner && !guestTokenIsValid(owner.guestToken)
    ? randomBytes(32).toString("hex")
    : undefined;

  return runTransaction(async (tx) => {
    const product = await tx.product.findUnique({ where: { id: productId } });
    if (!product || !product.isActive) throw new CartError(404, "Product not found");

    let cart = await tx.cart.findFirst({ where: cartWhere(owner) });
    let tokenToSet = newToken;

    if (!cart) {
      if ("userId" in owner) {
        cart = await tx.cart.create({ data: { userId: owner.userId } });
      } else {
        tokenToSet = newToken ?? randomBytes(32).toString("hex");
        cart = await tx.cart.create({
          data: { guestTokenHash: hashToken(tokenToSet), expiresAt: new Date(Date.now() + GUEST_CART_MS) },
        });
      }
    }

    const existing = await tx.cartItem.findUnique({ where: { cartId_productId: { cartId: cart.id, productId } } });
    const newQuantity = (existing?.quantity ?? 0) + quantity;
    if (newQuantity > 100) throw new CartError(400, "A cart can contain at most 100 of one product");
    if (newQuantity > product.stock) throw new CartError(409, "Not enough stock available");

    if (!existing) {
      const count = await tx.cartItem.count({ where: { cartId: cart.id } });
      if (count >= 100) throw new CartError(400, "A cart can contain at most 100 different products");
    }

    await tx.cartItem.upsert({
      where: { cartId_productId: { cartId: cart.id, productId } },
      create: { cartId: cart.id, productId, quantity: newQuantity },
      update: { quantity: newQuantity },
    });

    const items = await tx.cartItem.findMany({ where: { cartId: cart.id }, ...cartItems });
    return { cart: formatCart(items), guestToken: tokenToSet };
  });
}

export async function updateItem(owner: CartOwner, productId: bigint, quantity: number) {
  return runTransaction(async (tx) => {
    const cart = await tx.cart.findFirst({ where: cartWhere(owner) });
    if (!cart) throw new CartError(404, "Cart item not found");
    const item = await tx.cartItem.findUnique({
      where: { cartId_productId: { cartId: cart.id, productId } },
      include: { product: true },
    });
    if (!item) throw new CartError(404, "Cart item not found");
    if (!item.product.isActive) throw new CartError(409, "Product is no longer available");
    if (quantity > item.product.stock) throw new CartError(409, "Not enough stock available");

    await tx.cartItem.update({ where: { id: item.id }, data: { quantity } });
    const items = await tx.cartItem.findMany({ where: { cartId: cart.id }, ...cartItems });
    return formatCart(items);
  });
}

export async function removeItem(owner: CartOwner, productId: bigint) {
  return runTransaction(async (tx) => {
    const cart = await tx.cart.findFirst({ where: cartWhere(owner) });
    if (!cart) throw new CartError(404, "Cart item not found");
    const result = await tx.cartItem.deleteMany({ where: { cartId: cart.id, productId } });
    if (!result.count) throw new CartError(404, "Cart item not found");
    const items = await tx.cartItem.findMany({ where: { cartId: cart.id }, ...cartItems });
    return formatCart(items);
  });
}

export async function clearCart(owner: CartOwner) {
  return runTransaction(async (tx) => {
    const cart = await tx.cart.findFirst({ where: cartWhere(owner) });
    if (cart) await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    return formatCart([]);
  });
}

// Merge only after every guest item has passed validation. The transaction keeps
// both carts unchanged if an item cannot be moved.
export async function mergeGuestCart(userId: bigint, guestToken: string | undefined) {
  return runTransaction(async (tx) => {
    const guestCart = await tx.cart.findFirst({
      where: cartWhere({ guestToken }),
      include: { items: cartItems },
    });
    let userCart = await tx.cart.findUnique({
      where: { userId },
      include: { items: cartItems },
    });

    if (!guestCart || guestCart.items.length === 0) {
      if (guestCart) await tx.cart.delete({ where: { id: guestCart.id } });
      return { merged: false, cart: formatCart(userCart?.items ?? []) };
    }

    const existingItems = new Map(userCart?.items.map((item) => [item.productId, item]) ?? []);
    const newProducts = guestCart.items.filter((item) => !existingItems.has(item.productId));
    if (existingItems.size + newProducts.length > 100) {
      throw new CartError(409, "Combined cart exceeds the 100 product limit");
    }

    for (const item of guestCart.items) {
      const totalQuantity = item.quantity + (existingItems.get(item.productId)?.quantity ?? 0);
      if (!item.product.isActive) {
        throw new CartError(409, `Product is no longer available: ${item.product.name}`);
      }
      if (totalQuantity > 100 || totalQuantity > item.product.stock) {
        throw new CartError(409, `Cannot merge quantity for: ${item.product.name}`);
      }
    }

    if (!userCart) {
      const created = await tx.cart.create({ data: { userId }, include: { items: cartItems } });
      userCart = created;
    }

    for (const item of guestCart.items) {
      const existing = existingItems.get(item.productId);
      await tx.cartItem.upsert({
        where: { cartId_productId: { cartId: userCart.id, productId: item.productId } },
        create: { cartId: userCart.id, productId: item.productId, quantity: item.quantity },
        update: { quantity: (existing?.quantity ?? 0) + item.quantity },
      });
    }

    await tx.cart.delete({ where: { id: guestCart.id } });
    const items = await tx.cartItem.findMany({ where: { cartId: userCart.id }, ...cartItems });
    return { merged: true, cart: formatCart(items) };
  });
}
