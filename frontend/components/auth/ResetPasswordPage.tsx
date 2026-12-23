"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/components/auth/AuthProvider";

export function ResetPasswordPage() {
  const { refresh } = useAuth();
  const initialized = useRef(false);
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    const value = window.location.hash.slice(1);
    window.history.replaceState(null, "", window.location.pathname);
    if (/^[a-f0-9]{64}$/.test(value)) setToken(value);
    else setError("This link is missing or invalid. Request a new one.");
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (password !== confirmation) { setError("Passwords do not match."); return; }
    setBusy(true); setError("");
    try {
      await api.resetPassword(token, password);
      setToken(""); setPassword(""); setConfirmation(""); setComplete(true);
      await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not reset your password."); }
    finally { setBusy(false); }
  }

  return <main className="container auth-page"><div className="auth-card">
    <span className="section-kicker">YOUR ORIONIX ACCOUNT</span><h1>{complete ? "Password updated" : "Choose a new password"}</h1>
    {complete ? <div className="auth-success" role="status"><p>Your password has been changed. Sign in with your new password.</p><Link className="auth-submit" href="/login">Sign in</Link></div> : <>
      <p className="auth-intro">Use at least 12 characters for your new password.</p>
      {error && <p className="auth-message auth-message-error" role="alert">{error}</p>}
      {token && <form className="auth-form" onSubmit={submit}>
        <label>New password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        <label>Confirm password<input type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="new-password" minLength={12} maxLength={128} required /></label>
        <button className="auth-submit" disabled={busy}>{busy ? "Saving..." : "Reset password"}</button>
      </form>}
      <p className="auth-switch"><Link href="/forgot-password">Request another link</Link></p>
    </>}
  </div></main>;
}
