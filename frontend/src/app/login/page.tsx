"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { BrandMark } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { HorizonCanvas } from "@/components/HorizonCanvas";
import { SecurityNotice } from "@/components/SecurityNotice";

export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const router = useRouter();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!loading && user) {
      router.replace("/dashboard");
    }
  }, [loading, user, router]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(username, password);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-shell">
      <HorizonCanvas />

      <div className="auth-panel">
        <div>
          <Link href="/" className="wordmark">
            <BrandMark />
            <span>Mindful AI</span>
          </Link>
          <h1 style={{ marginTop: "var(--space-lg)" }}>Welcome back</h1>
          <p style={{ marginTop: "var(--space-xs)" }}>
            Sign in to continue your meditation and reflection history.
          </p>
        </div>

        {error && (
          <div className="alert alert--error" role="alert">
            {error}
          </div>
        )}

        <form className="auth-form" onSubmit={(e) => void handleSubmit(e)}>
          <div className="field">
            <label className="field__label" htmlFor="login-username">
              Username
            </label>
            <input
              id="login-username"
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              required
              placeholder="aria_calm"
              className="field__input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
            <span className="field__error">Please enter your username.</span>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="login-password">
              Password
            </label>
            <div className="password-wrap">
              <input
                id="login-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                enterKeyHint="done"
                required
                placeholder="Enter your password"
                className="field__input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              </button>
            </div>
            <span className="field__error">Please enter your password.</span>
          </div>

          <SecurityNotice compact />

          <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
            {submitting ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p style={{ fontSize: "var(--text-sm)" }}>
          New to Mindful AI?{" "}
          <Link href="/signup" style={{ color: "var(--color-ink)", fontWeight: 500 }}>
            Create account
          </Link>
        </p>
      </div>
    </main>
  );
}
