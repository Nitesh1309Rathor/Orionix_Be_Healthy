"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import type { AuthUser } from "@/lib/types";

type AuthContextValue = {
  user: AuthUser | null;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  mergeError: string;
  retryMerge: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ user: AuthUser; mergeError: string | null }>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mergeError, setMergeError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setUser((await api.me()).user);
    } catch (err) {
      setUser(null);
      if (!(err instanceof ApiError && err.status === 401)) setError("Unable to check your session. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (!user) return;
    const syncVerification = (event: StorageEvent) => {
      if (event.key === "orionix:email-verified") void refresh();
    };
    window.addEventListener("storage", syncVerification);
    return () => window.removeEventListener("storage", syncVerification);
  }, [user, refresh]);

  async function signIn(email: string, password: string) {
    const result = await api.login(email, password);
    setUser(result.user);
    setError("");
    if (result.user.role === "ADMIN") {
      setMergeError("");
      return { user: result.user, mergeError: null };
    }
    try {
      await api.mergeCart();
      setMergeError("");
      return { user: result.user, mergeError: null };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Your guest bag could not be merged.";
      setMergeError(message);
      return { user: result.user, mergeError: message };
    }
  }

  async function retryMerge() {
    await api.mergeCart();
    setMergeError("");
  }

  async function signOut() {
    await api.logout();
    setUser(null);
    setError("");
    setMergeError("");
  }

  return <AuthContext.Provider value={{ user, loading, error, refresh, mergeError, retryMerge, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
