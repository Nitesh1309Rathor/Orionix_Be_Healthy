import "../config/env.js";
import { z } from "zod";

const settingsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  pickup: z.string().trim().min(1),
});

export const shippingEnabled = () => process.env.SHIPROCKET_ENABLED === "true";

export function shippingSettings(readOnly = false) {
  const result = settingsSchema.safeParse({
    email: process.env.SHIPROCKET_EMAIL,
    password: process.env.SHIPROCKET_PASSWORD,
    pickup: process.env.SHIPROCKET_PICKUP_LOCATION,
  });
  if ((!readOnly && !shippingEnabled()) || !result.success) throw new Error("Shiprocket is disabled or its server settings are incomplete.");
  return result.data;
}

const base = "https://apiv2.shiprocket.in/v1/external";
let cached: { token: string; until: number } | undefined;
let login: Promise<string> | undefined;

async function call(path: string, body?: unknown, token?: string): Promise<Record<string, any>> {
  const response = await fetch(base + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data || typeof data !== "object") throw new Error("Shiprocket request failed (HTTP " + response.status + ").");
  return data;
}

async function token(readOnly = false) {
  if (cached && cached.until > Date.now()) return cached.token;
  if (!login) {
    login = (async () => {
      const settings = shippingSettings(readOnly);
      const result = await call("/auth/login", { email: settings.email, password: settings.password });
      if (typeof result.token !== "string" || !result.token) throw new Error("Shiprocket authentication failed.");
      cached = { token: result.token, until: Date.now() + 12 * 60 * 60 * 1000 };
      return cached.token;
    })().finally(() => { login = undefined; });
  }
  return login;
}

export async function shiprocketCall(path: string, body?: unknown) {
  const auth = await token();
  try { return await call(path, body, auth); }
  catch (error) { cached = undefined; throw error; }
}

// Read-only lookup remains available while booking is disabled.
export async function lookupShiprocketOrder(channelOrderId: string) {
  const auth = await token(true);
  const query = new URLSearchParams({ filter_by: "channel_order_id", filter: channelOrderId });
  try { return await call(`/orders?${query}`, undefined, auth); }
  catch (error) { cached = undefined; throw error; }
}
