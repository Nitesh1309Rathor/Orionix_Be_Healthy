"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/components/auth/AuthProvider";

export function VerifyEmailPage() {
  const { user, refresh } = useAuth();
  const [token, setToken] = useState("");
  const [status, setStatus] = useState("");
  const [complete, setComplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    const value = window.location.hash.slice(1);
    if (value) {
      setToken(value);
      window.history.replaceState(null, "", window.location.pathname);
    } else setStatus("This link is missing a verification token. Sign in to request another email.");
  }, []);

  async function verify() {
    if (busy || !token) return;
    setBusy(true);
    setStatus("");
    try {
      await api.verifyEmail(token);
      setComplete(true);
      setToken("");
      try { localStorage.setItem("orionix:email-verified", String(Date.now())); } catch { /* Verification still succeeds if storage is unavailable. */ }
      if (user) await refresh();
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not verify your email."); }
    finally { setBusy(false); }
  }

  return <main className="container auth-page"><div className="auth-card">
    <span className="section-kicker">YOUR ORIONIX ACCOUNT</span>
    <h1>{complete ? "Email verified" : "Verify your email"}</h1>
    <p className="auth-intro">{complete ? "The email address for this link has been verified. Sign in to that account to continue." : "Confirm your email address to continue shopping with Orionix."}</p>
    {status && <p className="auth-message auth-message-error" role="alert">{status}</p>}
    {token && !complete && <button className="auth-submit" disabled={busy} onClick={() => void verify()}>{busy ? "Verifying..." : "Verify email"}</button>}
    <p className="auth-switch"><Link href={user ? "/account" : "/login"}>{user ? "Back to your account" : "Sign in to your account"}</Link></p>
  </div></main>;
}
