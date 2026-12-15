"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu, Users, X } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "./AuthProvider";
import { SeasonToggle } from "./SeasonToggle";

export const CONNECTIONS_CHANGED_EVENT = "mindful:connections-changed";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview" },
  { href: "/meditate", label: "Meditate" },
  { href: "/reflect", label: "Reflect" },
  { href: "/breathe", label: "Breathe" },
  { href: "/community", label: "Fellows", showFellowIcon: true },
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
  const [pendingConnections, setPendingConnections] = useState(0);
  const drawerRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) {
      setPendingConnections(0);
      return;
    }
    let active = true;
    const loadCount = async () => {
      try {
        const res = await api.getPendingConnectionCount();
        if (active) setPendingConnections(res.pending_incoming_count);
      } catch {
        // Ignore transient count refresh errors.
      }
    };
    void loadCount();

    const handleRefresh = () => {
      void loadCount();
    };
    window.addEventListener("focus", handleRefresh);
    window.addEventListener(CONNECTIONS_CHANGED_EVENT, handleRefresh);
    return () => {
      active = false;
      window.removeEventListener("focus", handleRefresh);
      window.removeEventListener(CONNECTIONS_CHANGED_EVENT, handleRefresh);
    };
  }, [user, pathname]);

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
            {NAV_ITEMS.map((item) => {
              const showFellow = "showFellowIcon" in item && item.showFellowIcon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="app-nav__link"
                  aria-current={pathname === item.href ? "page" : undefined}
                >
                  {showFellow && (
                    <span className="nav-icon-wrap">
                      <Users size={15} aria-hidden="true" />
                      {pendingConnections > 0 && (
                        <span
                          className="notif-dot"
                          aria-label={`${pendingConnections} pending connection request${pendingConnections === 1 ? "" : "s"}`}
                        />
                      )}
                    </span>
                  )}
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="app-user-actions">
            <SeasonToggle />
            <Link
              href="/community"
              className="icon-btn mobile-fellows-btn"
              aria-label={
                pendingConnections > 0
                  ? `Fellows (${pendingConnections} pending request${pendingConnections === 1 ? "" : "s"})`
                  : "Fellows"
              }
              title="Fellow Meditators"
            >
              <span className="nav-icon-wrap">
                <Users size={15} aria-hidden="true" />
                {pendingConnections > 0 && <span className="notif-dot" aria-hidden="true" />}
              </span>
            </Link>

            <Link
              href="/settings"
              className="app-user-badge"
              title={`${user.display_name} (@${user.username})`}
            >
              <span className="app-user-badge__avatar" aria-hidden="true">
                {initial}
              </span>
              <span className="app-user-badge__name">{user.display_name}</span>
            </Link>

            <button
              type="button"
              className="icon-btn desktop-signout-btn"
              onClick={() => void handleLogout()}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={15} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="icon-btn mobile-menu-btn"
              aria-label="Open navigation menu"
              title="Menu"
              onClick={() => setMenuOpen(true)}
            >
              <Menu size={16} aria-hidden="true" />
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

          <div className="drawer-user-row">
            <div className="request-row__identity">
              <span className="app-user-badge__avatar" aria-hidden="true">
                {initial}
              </span>
              <div className="request-row__meta">
                <span className="request-row__name">{user.display_name}</span>
                <span className="request-row__handle">@{user.username}</span>
              </div>
            </div>
            <SeasonToggle compactOnMobile={false} />
          </div>

          <nav style={{ display: "flex", flexDirection: "column", gap: "var(--space-xs)" }}>
            {NAV_ITEMS.map((item) => {
              const showFellow = "showFellowIcon" in item && item.showFellowIcon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="app-nav__link"
                  aria-current={pathname === item.href ? "page" : undefined}
                  onClick={() => setMenuOpen(false)}
                >
                  {showFellow && (
                    <span className="nav-icon-wrap">
                      <Users size={15} aria-hidden="true" />
                      {pendingConnections > 0 && <span className="notif-dot" aria-hidden="true" />}
                    </span>
                  )}
                  <span>{item.label}</span>
                </Link>
              );
            })}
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
