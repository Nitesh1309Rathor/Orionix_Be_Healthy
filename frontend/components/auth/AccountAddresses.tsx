"use client";

import { useCallback, useEffect, useState } from "react";
import { MapPin, Plus } from "lucide-react";
import { AddressForm } from "@/components/checkout/AddressForm";
import { api } from "@/lib/api";
import type { Address } from "@/lib/types";

export function AccountAddresses({ name }: { name: string }) {
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setAddresses(await api.addresses());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your addresses.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <section className="account-card account-addresses">
      <div className="account-addresses-heading">
        <div className="account-addresses-title">
          <span className="account-icon"><MapPin size={22} aria-hidden="true" /></span>
          <div><h2>Saved addresses</h2><p>Choose any saved address when you check out.</p></div>
        </div>
        {!showForm && !loading && !error && (
          <button className="checkout-secondary" type="button" onClick={() => setShowForm(true)}><Plus size={16} /> Add address</button>
        )}
      </div>
      {loading ? <p role="status">Loading addresses...</p> : error ? (
        <div className="checkout-error" role="alert">{error} <button type="button" onClick={() => void load()}>Try again</button></div>
      ) : addresses.length ? (
        <div className="account-address-list">
          {addresses.map((address) => (
            <address className="account-address-card" key={address.id}>
              <strong>{address.fullName}</strong>
              <span>{address.line1}{address.line2 ? `, ${address.line2}` : ""}</span>
              <span>{address.city}, {address.state} {address.postalCode}</span>
              <span>{address.country}</span>
              <span>{address.phone}</span>
            </address>
          ))}
        </div>
      ) : <p className="account-address-empty">No addresses saved yet. Add one for a faster checkout.</p>}
      {showForm && (
        <AddressForm name={name} onCancel={() => setShowForm(false)} onSaved={(address) => { setAddresses((previous) => [address, ...previous]); setShowForm(false); }} />
      )}
    </section>
  );
}
