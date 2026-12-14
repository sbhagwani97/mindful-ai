"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { BrandMark } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { HorizonCanvas } from "@/components/HorizonCanvas";
import { SecurityNotice } from "@/components/SecurityNotice";

export default function SignupPage() {
  const { user, loading, signup } = useAuth();
  const router = useRouter();

  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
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
      await signup(username, password, displayName);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create account.");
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
          <h1 style={{ marginTop: "var(--space-lg)" }}>Create account</h1>
          <p style={{ marginTop: "var(--space-xs)" }}>
            Start a private space for meditation, reflection, and breathwork.
          </p>
        </div>

        {error && (
          <div className="alert alert--error" role="alert">
            {error}
          </div>
        )}

        <form className="auth-form" onSubmit={(e) => void handleSubmit(e)}>
          <div className="field">
            <label className="field__label" htmlFor="signup-username">
              Username
            </label>
            <span id="signup-username-hint" className="field__hint">
              3 to 40 letters, numbers, dots, underscores, or hyphens.
            </span>
            <input
              id="signup-username"
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              required
              minLength={3}
              maxLength={40}
              pattern="[a-zA-Z0-9_.\-]{3,40}"
              aria-describedby="signup-username-hint"
              placeholder="aria_calm"
              className="field__input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
            <span className="field__error">
              Use 3 to 40 letters, numbers, dots, underscores, or hyphens.
            </span>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="signup-name">
              Display name (optional)
            </label>
            <input
              id="signup-name"
              name="name"
              type="text"
              autoComplete="name"
              enterKeyHint="next"
              placeholder="Aria"
              className="field__input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field__label" htmlFor="signup-password">
              Password
            </label>
            <span id="signup-password-hint" className="field__hint">
              At least 8 characters.
            </span>
            <div className="password-wrap">
              <input
                id="signup-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                enterKeyHint="done"
                required
                minLength={8}
                aria-describedby="signup-password-hint"
                placeholder="Create a password"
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
            <span className="field__error">Password must be at least 8 characters.</span>
          </div>

          <SecurityNotice />

          <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
            {submitting ? "Creating account…" : "Create account"}
          </button>
        </form>

        <p style={{ fontSize: "var(--text-sm)" }}>
          Already have an account?{" "}
          <Link href="/login" style={{ color: "var(--color-ink)", fontWeight: 500 }}>
            Sign in
          </Link>
        </p>
      </div>
    </main>
  );
}
