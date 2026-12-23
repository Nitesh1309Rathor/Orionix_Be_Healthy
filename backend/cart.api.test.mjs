import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, before, test } from "node:test";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/test";
process.env.FRONTEND_URL = "http://127.0.0.1:5173";

const { default: app } = await import("./dist/app.js");
const { default: prisma } = await import("./dist/lib/prisma.js");
const origin = process.env.FRONTEND_URL;
const token = "a".repeat(64);
const tokenHash = createHash("sha256").update(token).digest("hex");
const user = { id: 10n, email: "test@example.com", name: "Test", role: "CUSTOMER" };
const product = { id: 1n, name: "Test patch", slug: "test-patch", pricePaise: 34900, stock: 5, isActive: true };
let nextId = 1n;
const carts = [];
const items = [];
let server;
let baseUrl;
let guestCookie;

function findCart(where) {
  return carts.find((cart) => {
    if (where.id !== undefined) return cart.id === where.id;
    if (where.userId !== undefined) return cart.userId === where.userId;
    return cart.guestTokenHash === where.guestTokenHash && cart.expiresAt > where.expiresAt.gt;
  }) ?? null;
}

const cartApi = {
  async findFirst({ where, include }) {
    const cart = findCart(where);
    if (!cart || !include) return cart;
    return { ...cart, items: items.filter((item) => item.cartId === cart.id).map((item) => ({ ...item, product })) };
  },
  async create({ data }) {
    const cart = { id: nextId++, ...data };
    carts.push(cart);
    return cart;
  },
};
const itemApi = {
  async findUnique({ where, include }) {
    const key = where.cartId_productId;
    const item = items.find((entry) => entry.cartId === key.cartId && entry.productId === key.productId);
    return item ? (include ? { ...item, product } : item) : null;
  },
  async count({ where }) { return items.filter((item) => item.cartId === where.cartId).length; },
  async upsert({ where, create, update }) {
    const key = where.cartId_productId;
    let item = items.find((entry) => entry.cartId === key.cartId && entry.productId === key.productId);
    if (item) Object.assign(item, update);
    else { item = { id: nextId++, ...create }; items.push(item); }
    return item;
  },
  async findMany({ where }) {
    return items.filter((item) => item.cartId === where.cartId).map((item) => ({ ...item, product }));
  },
  async update({ where, data }) { const item = items.find((entry) => entry.id === where.id); Object.assign(item, data); return item; },
  async deleteMany({ where }) {
    let count = 0;
    for (let index = items.length - 1; index >= 0; index--) {
      if (items[index].cartId === where.cartId && (where.productId === undefined || items[index].productId === where.productId)) {
        items.splice(index, 1);
        count++;
      }
    }
    return { count };
  },
};
const tx = {
  cart: cartApi,
  cartItem: itemApi,
  product: { async findUnique({ where }) { return where.id === product.id ? product : null; } },
};
prisma.cart.findFirst = cartApi.findFirst;
prisma.session.findUnique = async ({ where }) => where.tokenHash === tokenHash
  ? { userId: user.id, user, expiresAt: new Date(Date.now() + 60000) }
  : null;
prisma.$transaction = async (callback) => callback(tx);

before(async () => {
  server = await new Promise((resolve, reject) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
    listener.on("error", reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { if (server) await new Promise((resolve) => server.close(resolve)); await prisma.$disconnect(); });

async function request(path, { method = "GET", cookie, body, includeOrigin = true } = {}) {
  const headers = {};
  if (includeOrigin) headers.Origin = origin;
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: response.status, body: await response.json(), cookie: response.headers.get("set-cookie") };
}

test("guest can add, view, update, remove and clear cart items", async () => {
  let result = await request("/api/cart");
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { items: [], subtotalPaise: 0 });
  result = await request("/api/cart/items", { method: "POST", body: { productId: "1", quantity: 2 } });
  assert.equal(result.status, 200);
  assert.equal(result.body.subtotalPaise, 69800);
  assert.match(result.cookie, /HttpOnly/);
  assert.match(result.cookie, /SameSite=Strict/);
  guestCookie = result.cookie.split(";")[0];
  result = await request("/api/cart", { cookie: guestCookie });
  assert.equal(result.body.items[0].quantity, 2);
  result = await request("/api/cart/items/1", { method: "PATCH", cookie: guestCookie, body: { quantity: 3 } });
  assert.equal(result.body.subtotalPaise, 104700);
  result = await request("/api/cart/items/1", { method: "DELETE", cookie: guestCookie });
  assert.deepEqual(result.body, { items: [], subtotalPaise: 0 });
  result = await request("/api/cart", { method: "DELETE", cookie: guestCookie });
  assert.equal(result.status, 200);
});

test("validates input, stock, and origin", async () => {
  assert.equal((await request("/api/cart/items", { method: "POST", body: { productId: "x", quantity: 1 } })).status, 400);
  assert.equal((await request("/api/cart/items", { method: "POST", body: { productId: "1", quantity: 0 } })).status, 400);
  assert.equal((await request("/api/cart/items", { method: "POST", cookie: guestCookie, body: { productId: "1", quantity: 6 } })).status, 409);
  assert.equal((await request("/api/cart/items/999", { method: "DELETE", cookie: guestCookie })).status, 404);
  assert.equal((await request("/api/cart", { method: "DELETE", cookie: guestCookie, includeOrigin: false })).status, 403);
});

test("account carts are isolated from guest carts and invalid sessions are rejected", async () => {
  const session = `session=${token}`;
  let result = await request("/api/cart/items", { method: "POST", cookie: session, body: { productId: "1", quantity: 1 } });
  assert.equal(result.status, 200);
  assert.equal(result.body.items[0].quantity, 1);
  result = await request("/api/cart", { cookie: guestCookie });
  assert.equal(result.body.items.length, 0);
  result = await request("/api/cart", { cookie: "session=" + "b".repeat(64) });
  assert.equal(result.status, 401);
});
