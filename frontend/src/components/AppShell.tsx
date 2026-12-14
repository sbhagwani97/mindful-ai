"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu, X } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { SeasonToggle } from "./SeasonToggle";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview" },
  { href: "/meditate", label: "Meditate" },
  { href: "/reflect", label: "Reflect" },
  { href: "/breathe", label: "Breathe" },
  { href: "/settings", label: "Settings" },
] as const;

export function BrandMark() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      className="wordmark__mark"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.75" />
      <circle cx="12" cy="12" r="4" fill="currentColor" />
    </svg>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const drawerRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    const drawer = drawerRef.current;
    if (!drawer) return;
    if (menuOpen && !drawer.open) {
      drawer.showModal();
    } else if (!menuOpen && drawer.open) {
      drawer.close();
    }
  }, [menuOpen]);

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    router.replace("/login");
  };

  if (loading || !user) {
    return (
      <div className="app-shell">
        <main className="app-main app-container">
          <p>Loading your workspace…</p>
        </main>
      </div>
    );
  }

  const initial = (user.display_name.trim()[0] || "M").toUpperCase();

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="app-container top-bar__inner">
          <Link href="/dashboard" className="wordmark">
            <BrandMark />
            <span>Mindful AI</span>
          </Link>

          <nav className="app-nav" aria-label="Workspace">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="app-nav__link"
                aria-current={pathname === item.href ? "page" : undefined}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="app-user-actions">
            <SeasonToggle />
            <span className="app-user-badge">
              <span className="app-user-badge__avatar" aria-hidden="true">
                {initial}
              </span>
              <span>{user.display_name}</span>
            </span>

            <button
              type="button"
              className="btn btn--app btn--ghost"
              onClick={() => void handleLogout()}
            >
              <LogOut size={15} aria-hidden="true" />
              <span>Sign out</span>
            </button>

            <button
              type="button"
              className="btn btn--app mobile-menu-btn"
              aria-label="Open navigation menu"
              onClick={() => setMenuOpen(true)}
            >
              <Menu size={16} aria-hidden="true" />
              <span>Menu</span>
            </button>
          </div>
        </div>
      </header>

      <dialog
        ref={drawerRef}
        aria-label="Workspace navigation"
        onClose={() => setMenuOpen(false)}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="wordmark">
              <BrandMark />
              <span>Mindful AI</span>
            </span>
            <button
              type="button"
              className="btn btn--app btn--ghost"
              aria-label="Close navigation menu"
              onClick={() => setMenuOpen(false)}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>

          <nav style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}>
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="app-nav__link"
                aria-current={pathname === item.href ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <button
            type="button"
            className="btn btn--app"
            onClick={() => void handleLogout()}
          >
            <LogOut size={15} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </dialog>

      <main className="app-main">
        <div className="app-container">{children}</div>
      </main>
    </div>
  );
}
