"use client";

import { useState } from "react";
import type { AddressInput } from "@/lib/types";
import { api } from "@/lib/api";
import type { Address } from "@/lib/types";

type Props = { name: string; onSaved: (address: Address) => void; onCancel: () => void };

export function AddressForm({ name, onSaved, onCancel }: Props) {
  const [form, setForm] = useState<AddressInput>({ fullName: name, phone: "", line1: "", line2: "", city: "", state: "", postalCode: "", country: "India" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function update(field: keyof AddressInput, value: string) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try { onSaved(await api.createAddress(form)); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not save your address."); }
    finally { setBusy(false); }
  }

  return (
    <form className="checkout-address-form" onSubmit={submit}>
      <h3>New delivery address</h3>
      <div className="checkout-fields">
        <label>Full name<input required maxLength={100} autoComplete="name" value={form.fullName} onChange={(event) => update("fullName", event.target.value)} /></label>
        <label>Phone number<input required maxLength={20} type="tel" autoComplete="tel" placeholder="10-digit mobile or phone number" value={form.phone} onChange={(event) => update("phone", event.target.value)} /></label>
        <label className="checkout-wide">Address line 1<input required maxLength={200} autoComplete="address-line1" value={form.line1} onChange={(event) => update("line1", event.target.value)} /></label>
        <label className="checkout-wide">Address line 2 <span>(optional)</span><input maxLength={200} autoComplete="address-line2" value={form.line2 ?? ""} onChange={(event) => update("line2", event.target.value)} /></label>
        <label>City<input required maxLength={100} autoComplete="address-level2" value={form.city} onChange={(event) => update("city", event.target.value)} /></label>
        <label>State<input required maxLength={100} autoComplete="address-level1" value={form.state} onChange={(event) => update("state", event.target.value)} /></label>
        <label>PIN code<input required maxLength={12} inputMode="numeric" autoComplete="postal-code" placeholder="6-digit PIN code" value={form.postalCode} onChange={(event) => update("postalCode", event.target.value)} /></label>
        <label>Country<input required maxLength={100} autoComplete="country-name" value={form.country} onChange={(event) => update("country", event.target.value)} /></label>
      </div>
      {error && <p className="checkout-error" role="alert">{error}</p>}
      <div className="checkout-actions"><button className="checkout-primary" disabled={busy}>{busy ? "Saving..." : "Save address"}</button><button type="button" className="checkout-secondary" onClick={onCancel} disabled={busy}>Cancel</button></div>
    </form>
  );
}
