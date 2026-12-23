"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowUpRight, LayoutDashboard, LogOut, Mail, MapPin, Package, ShoppingBag, Sparkles, UserRound } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { AccountAddresses } from "@/components/auth/AccountAddresses";
import { api } from "@/lib/api";
import { EditUnverifiedEmail } from "@/components/auth/EditUnverifiedEmail";
import { EditName } from "@/components/auth/EditName";

export function AccountPage() {
  const router = useRouter();
  const { user, loading, error, refresh, mergeError, retryMerge, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [section, setSection] = useState<"profile" | "addresses">("profile");
  const [verificationMessage, setVerificationMessage] = useState("");
  const [verificationBusy, setVerificationBusy] = useState(false);
  useEffect(() => {
    const updateSection = () => setSection(window.location.hash === "#addresses" ? "addresses" : "profile");
    updateSection();
    window.addEventListener("hashchange", updateSection);
    return () => window.removeEventListener("hashchange", updateSection);
  }, []);

  async function logout() {
    setBusy(true);
    setMessage("");
    try {
      await signOut();
      router.replace("/login");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not sign out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function merge() {
    setBusy(true);
    setMessage("");
    try {
      await retryMerge();
      setMessage("Your guest bag has been checked and merged.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not merge your guest bag. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resendVerification() {
    setVerificationBusy(true);
    setVerificationMessage("");
    try { await api.resendVerification(); setVerificationMessage("Verification code sent. Check your inbox and spam folder."); }
    catch (err) { setVerificationMessage(err instanceof Error ? err.message : "Could not send the verification email."); }
    finally { setVerificationBusy(false); }
  }

  if (loading)
    return (
      <main className="container auth-page">
        <p role="status">Loading your account...</p>
      </main>
    );
  if (error)
    return (
      <main className="container auth-page">
        <div className="auth-card">
          <p role="alert">{error}</p>
          <button className="auth-submit" onClick={() => void refresh()}>
            Try again
          </button>
        </div>
      </main>
    );
  if (!user)
    return (
      <main className="container auth-page">
        <div className="auth-card">
          <h1>Your account</h1>
          <p className="auth-intro">Sign in to view your account.</p>
          <Link className="auth-submit" href="/login">
            Sign in
          </Link>
          <p className="auth-switch">
            New to Orionix? <Link href="/signup">Create an account</Link>
          </p>
        </div>
      </main>
    );

  const isAdmin = user.role === "ADMIN";
  return (
    <main className="container account-page">
      <Link className="order-back-link" href={isAdmin ? "/admin" : "/"}><ArrowLeft size={16} /> {isAdmin ? "Back to dashboard" : "Back to home"}</Link>
      <div className="profile-layout">
        <aside className="profile-sidebar">
          <div className="profile-greeting"><span className="profile-avatar">{user.name.trim().charAt(0).toUpperCase() || "U"}</span><div><small>WELCOME BACK</small><strong>{user.name}</strong><span>Your Orionix space</span></div></div>
          <nav className="profile-nav" aria-label="Account navigation">
            {isAdmin ? <Link href="/admin"><LayoutDashboard size={19} /> Admin dashboard</Link> : <Link href="/orders"><Package size={19} /> My orders</Link>}
            <span className="profile-nav-heading"><UserRound size={19} /> Account settings</span>
            <button type="button" className={section === "profile" ? "selected" : ""} onClick={() => { history.replaceState(null, "", "/account"); setSection("profile"); }} aria-current={section === "profile" ? "page" : undefined}><UserRound size={17} /> Profile information</button>
            {!isAdmin && <><button type="button" className={section === "addresses" ? "selected" : ""} onClick={() => { history.replaceState(null, "", "/account#addresses"); setSection("addresses"); }} aria-current={section === "addresses" ? "page" : undefined}><MapPin size={17} /> Saved addresses</button><Link href="/cart"><ShoppingBag size={19} /> Your bag</Link></>}
            <button type="button" onClick={logout} disabled={busy}><LogOut size={19} /> {busy ? "Please wait..." : "Sign out"}</button>
          </nav>
        </aside>
        <div className="profile-main">
          {mergeError && !isAdmin && <div className="account-alert" role="alert"><strong>Your guest bag could not be merged.</strong><p>{mergeError} Your guest bag is preserved. You can retry, or sign out to view it.</p><button type="button" onClick={merge} disabled={busy}>Retry bag merge</button></div>}
          {message && <p className="account-message" role="status">{message}</p>}
          {!isAdmin && !user.emailVerifiedAt && <div className="account-alert"><strong>Verify your email</strong><p>Enter the code sent to {user.email}.</p><Link href="/verify-otp">Enter verification code</Link><button type="button" disabled={verificationBusy} onClick={() => void resendVerification()}>{verificationBusy ? "Sending..." : "Send a new code"}</button>{verificationMessage && <p role="status">{verificationMessage}</p>}</div>}
          {section === "addresses" && !isAdmin ? <AccountAddresses key={user.id} name={user.name} /> : <section className="account-card profile-information">
            <div className="profile-welcome"><div><span className="profile-eyebrow"><Sparkles size={14} /> A LITTLE SPACE FOR YOU</span><h1>Good to see you, {user.name.split(" ")[0]}.</h1><p>Everything you need, all in one place.</p></div><span className="profile-welcome-mark" aria-hidden="true"><UserRound size={34} strokeWidth={1.4} /></span></div>
            <div className="profile-details-heading"><div><span className="section-kicker">YOUR DETAILS</span><h2>Profile information</h2></div><span className="profile-readonly">Saved details</span></div>
            <dl className="profile-fields"><div><dt><UserRound size={15} /> Full name</dt><dd>{user.name}</dd></div><div><dt><Mail size={15} /> Email address</dt><dd>{user.email}</dd></div></dl>
            {!isAdmin && <EditName name={user.name} onUpdated={async () => { setMessage("Your name has been updated."); await refresh(); }} />}
            {!isAdmin && !user.emailVerifiedAt && <EditUnverifiedEmail onUpdated={async (emailSent) => { setMessage(emailSent ? "Email updated. Check your inbox for the verification code." : "Email updated, but the verification code could not be sent. Request another code above."); setVerificationMessage(""); await refresh(); }} />}
            <div className="profile-help"><h2>{isAdmin ? "Manage your store" : "Your shortcuts"}</h2><p>{isAdmin ? "Head to your dashboard to manage products and orders." : "Pick up right where you left off."}</p><div className="profile-shortcuts">{isAdmin ? <Link href="/admin"><span className="profile-shortcut-icon"><LayoutDashboard size={20} /></span><span><strong>Admin dashboard</strong><small>Manage your store</small></span><ArrowUpRight size={17} /></Link> : <><Link href="/orders"><span className="profile-shortcut-icon"><Package size={20} /></span><span><strong>My orders</strong><small>Track your deliveries</small></span><ArrowUpRight size={17} /></Link><button type="button" onClick={() => { history.replaceState(null, "", "/account#addresses"); setSection("addresses"); }}><span className="profile-shortcut-icon"><MapPin size={20} /></span><span><strong>Saved addresses</strong><small>Manage delivery details</small></span><ArrowUpRight size={17} /></button></>}</div></div>
          </section>}
        </div>
      </div>
    </main>
  );
}
