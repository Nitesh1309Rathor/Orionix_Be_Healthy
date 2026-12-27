import { timingSafeEqual } from "node:crypto";

export type WebhookAuthResult = "accepted" | "secret_missing" | "header_missing" | "token_mismatch";

export function webhookAuthResult(secret: string | undefined, supplied: string | undefined): WebhookAuthResult {
  if (!secret) return "secret_missing";
  if (!supplied) return "header_missing";
  const expected = Buffer.from(secret);
  const received = Buffer.from(supplied);
  return expected.length === received.length && timingSafeEqual(expected, received) ? "accepted" : "token_mismatch";
}
