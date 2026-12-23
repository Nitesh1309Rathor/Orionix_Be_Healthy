"use client";

import { useState } from "react";
import { api } from "@/lib/api";

export function EditName({ name, onUpdated }: { name: string; onUpdated: () => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try { await api.changeName(value.trim()); setEditing(false); await onUpdated(); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not update your name."); }
    finally { setBusy(false); }
  }

  if (!editing) return <button type="button" className="profile-edit-email" onClick={() => { setValue(name); setEditing(true); }}>Edit name</button>;
  return <form className="auth-form profile-email-form" onSubmit={save}>
    <label>Full name<input value={value} onChange={(event) => setValue(event.target.value)} maxLength={100} autoComplete="name" required /></label>
    {error && <p className="auth-message auth-message-error" role="alert">{error}</p>}
    <div className="profile-email-actions"><button className="auth-submit" disabled={busy}>{busy ? "Saving..." : "Save name"}</button><button type="button" className="checkout-secondary" disabled={busy} onClick={() => { setEditing(false); setError(""); }}>Cancel</button></div>
  </form>;
}
