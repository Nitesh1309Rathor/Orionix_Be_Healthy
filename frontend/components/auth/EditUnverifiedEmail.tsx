"use client";

import { useState } from "react";
import { api } from "@/lib/api";

export function EditUnverifiedEmail({ onUpdated }: { onUpdated: (emailSent: boolean) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api.changeUnverifiedEmail(email.trim(), password);
      setPassword("");
      setEditing(false);
      await onUpdated(result.verificationEmailSent);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not update your email."); }
    finally { setBusy(false); }
  }

  if (!editing) return <button type="button" className="profile-edit-email" onClick={() => setEditing(true)}>Change unverified email</button>;

  return <form className="auth-form profile-email-form" onSubmit={save}>
    <p>Enter an email you can access. Your login email will change immediately, and your previous verification code will stop working.</p>
    <label>New email address<input type="email" autoComplete="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
    <label>Current password<input type="password" autoComplete="current-password" maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
    {error && <p className="auth-message auth-message-error" role="alert">{error}</p>}
    <div className="profile-email-actions"><button className="auth-submit" disabled={busy}>{busy ? "Saving..." : "Save email"}</button><button type="button" className="checkout-secondary" disabled={busy} onClick={() => { setPassword(""); setEditing(false); setError(""); }}>Cancel</button></div>
  </form>;
}
