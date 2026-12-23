"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/components/auth/AuthProvider";

export function VerifyOtpPage() {
  const router = useRouter();
  const { user, loading, error: authError, refresh, signOut } = useAuth();
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [nextCheckout, setNextCheckout] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setNextCheckout(params.get("next") === "checkout");
    if (params.get("send") === "failed") setError("We couldn't send your code. Please request another below.");
  }, []);

  async function verify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await api.verifyEmailOtp(code);
      await refresh();
      router.replace(nextCheckout ? "/checkout" : "/account");
    } catch (err) { setError(err instanceof Error ? err.message : "Could not verify your code."); }
    finally { setBusy(false); }
  }

  async function resend() {
    if (busy) return;
    setBusy(true); setError(""); setMessage("");
    try { await api.resendVerification(); setMessage("A new code was sent. Check your inbox and spam folder."); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not send the code."); }
    finally { setBusy(false); }
  }

  if (loading) return <main className="container auth-page"><p role="status">Checking your account...</p></main>;
  if (authError) return <main className="container auth-page"><div className="auth-card"><p role="alert">{authError}</p><button className="checkout-secondary" onClick={() => void refresh()}>Try again</button></div></main>;
  if (!user) return <main className="container auth-page"><div className="auth-card"><h1>Sign in to verify</h1><p className="auth-intro">Sign in to enter your verification code.</p><Link className="auth-submit" href="/login">Sign in</Link></div></main>;
  if (user.emailVerifiedAt) return <main className="container auth-page"><div className="auth-card"><h1>Email verified</h1><p className="auth-intro">Your email is already verified.</p><Link className="auth-submit" href={nextCheckout ? "/checkout" : "/account"}>Continue</Link></div></main>;
  return <main className="container auth-page"><div className="auth-card">
    <span className="section-kicker">ONE LAST STEP</span><h1>Verify your email</h1>
    <p className="auth-intro">Enter the 6-digit code sent to <strong>{user.email}</strong>. It expires in 10 minutes.</p>
    <form className="auth-form" onSubmit={verify}>
      <label>Verification code<input value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required /></label>
      {error && <p className="auth-message auth-message-error" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <button className="auth-submit" type="submit" disabled={busy || code.length !== 6}>{busy ? "Please wait..." : "Verify email"}</button>
    </form>
    <p className="auth-switch">Didn't receive a code? <button type="button" onClick={() => void resend()} disabled={busy}>Send another code</button>. Use the most recently sent code; wait a minute between requests.</p>
    <p className="auth-switch"><Link href="/account">Change your email</Link> · <button type="button" onClick={() => void signOut().then(() => router.replace("/login")).catch(() => setError("Could not sign out. Please try again."))}>Sign out</button></p>
  </div></main>;
}
