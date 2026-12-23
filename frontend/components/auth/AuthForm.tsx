"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/components/auth/AuthProvider";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const { user, loading, error: sessionError, refresh, signIn } = useAuth();
  const [nextCheckout, setNextCheckout] = useState(false);
  const signingIn = useRef(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [registered, setRegistered] = useState(false);
  const [verificationSent, setVerificationSent] = useState(false);
  const isSignup = mode === "signup";

  useEffect(() => {
    const checkout = new URLSearchParams(window.location.search).get("next") === "checkout";
    setNextCheckout(checkout);
    if (!loading && user && !signingIn.current) router.replace(user.role === "ADMIN" ? "/admin" : !user.emailVerifiedAt ? `/verify-otp${checkout ? "?next=checkout" : ""}` : checkout ? "/checkout" : "/account");
  }, [loading, user, router]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (isSignup) {
        const result = await api.signup(name.trim(), email.trim(), password);
        setVerificationSent(result.verificationEmailSent);
        signingIn.current = true;
        try {
          await signIn(email.trim(), password);
          setPassword("");
          const params = new URLSearchParams();
          if (nextCheckout) params.set("next", "checkout");
          if (!result.verificationEmailSent) params.set("send", "failed");
          router.replace(`/verify-otp${params.size ? `?${params}` : ""}`);
        } catch {
          setPassword("");
          setRegistered(true);
        }
      } else {
        signingIn.current = true;
        const result = await signIn(email.trim(), password);
        setPassword("");
        router.replace(result.user.role === "ADMIN" ? "/admin" : result.mergeError ? "/account" : !result.user.emailVerifiedAt ? `/verify-otp${nextCheckout ? "?next=checkout" : ""}` : nextCheckout ? "/checkout" : "/account");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      signingIn.current = false;
      setBusy(false);
    }
  }

  if (loading || user) return <main className="container auth-page"><div className="auth-state" role="status">Loading your account...</div></main>;

  return (
    <main className="container auth-page">
      <div className="auth-card">
        <span className="section-kicker">YOUR ORIONIX ACCOUNT</span>
        <h1>{isSignup ? "Create your account" : "Welcome back"}</h1>
        <p className="auth-intro">{isSignup ? "Save your details and keep your bag across visits." : "Sign in to access your account and your bag."}</p>
        {sessionError && <div className="auth-message auth-message-error" role="alert">{sessionError} <button type="button" onClick={() => void refresh()}>Try again</button></div>}
        {registered ? (
          <div className="auth-success" role="status">
            <p>{verificationSent ? "Your account has been created. Sign in to enter the verification code sent to your email." : "Your account has been created, but we could not send the code. Sign in to request another."}</p>
            <Link href={nextCheckout ? "/login?next=checkout" : "/login"} className="auth-submit">Sign in <ArrowRight size={17} /></Link>
          </div>
        ) : (
          <form className="auth-form" onSubmit={submit}>
            {isSignup && <label>Full name<input value={name} onChange={(event) => setName(event.target.value)} name="name" autoComplete="name" maxLength={100} required /></label>}
            <label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} name="email" autoComplete="email" maxLength={254} required /></label>
            <label>Password<span className="auth-password"><input type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} name="password" autoComplete={isSignup ? "new-password" : "current-password"} minLength={12} maxLength={128} required /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>
            {isSignup && <p className="auth-hint">Use at least 12 characters.</p>}
            {!isSignup && <Link href="/forgot-password" className="auth-forgot-link">Forgot password?</Link>}
            {error && <p className="auth-message auth-message-error" role="alert">{error}</p>}
            <button type="submit" className="auth-submit" disabled={busy || Boolean(sessionError)}>{busy ? "Please wait..." : isSignup ? "Create account" : "Sign in"} <ArrowRight size={17} /></button>
          </form>
        )}
        {!registered && <p className="auth-switch">{isSignup ? "Already have an account?" : "New to Orionix?"} <Link href={isSignup ? (nextCheckout ? "/login?next=checkout" : "/login") : (nextCheckout ? "/signup?next=checkout" : "/signup")}>{isSignup ? "Sign in" : "Create an account"}</Link></p>}
        <Link href="/shop" className="auth-guest">Continue shopping as a guest</Link>
      </div>
    </main>
  );
}
