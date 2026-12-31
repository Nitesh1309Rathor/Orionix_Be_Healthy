"use client";

import { useState } from "react";
import { api } from "@/lib/api";

export function ResumePhonepe({ orderNumber }: { orderNumber: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function resume() {
    setBusy(true); setMessage("");
    try {
      const result = await api.resumePhonepe(orderNumber);
      if (result.redirectUrl) { window.location.assign(result.redirectUrl); return; }
      if (["PAID", "FAILED", "CANCELLED"].includes(result.status)) { window.location.reload(); return; }
      setMessage("Payment is pending. Check again shortly.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not check payment."); }
    finally { setBusy(false); }
  }
  return <section className="order-card"><h2>PhonePe payment pending</h2>
    <p>Check the payment status before trying again.</p>
    <button type="button" className="checkout-secondary" disabled={busy} onClick={() => void resume()}>{busy ? "Checking…" : "Check or resume payment"}</button>
    {message && <p role="status">{message}</p>}
  </section>;
}
