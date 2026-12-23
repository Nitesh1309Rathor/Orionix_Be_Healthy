"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { api } from "@/lib/api";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try { await api.forgotPassword(email.trim()); setSent(true); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not request a reset. Please try again."); }
    finally { setBusy(false); }
  }

  return <main className="container auth-page"><div className="auth-card">
    <span className="section-kicker">YOUR ORIONIX ACCOUNT</span><h1>Forgot your password?</h1>
    {sent ? <div className="auth-success" role="status"><p>If an account exists for that email, a reset link will be sent. Check your inbox and spam folder. The link expires in 30 minutes.</p><button type="button" className="checkout-secondary" onClick={() => setSent(false)}>Try another email</button></div> : <>
      <p className="auth-intro">Enter your account email and we’ll send instructions to reset your password.</p>
      <form className="auth-form" onSubmit={submit}>
        <label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" maxLength={254} required /></label>
        {error && <p className="auth-message auth-message-error" role="alert">{error}</p>}
        <button className="auth-submit" disabled={busy}>{busy ? "Please wait..." : "Send reset link"}</button>
      </form>
    </>}
    <Link className="auth-guest" href="/login"><ArrowLeft size={15} /> Back to sign in</Link>
  </div></main>;
}
