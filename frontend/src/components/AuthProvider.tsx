"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getStoredToken, setStoredToken } from "@/lib/api";
import { applyThemePreference, readStoredTheme } from "@/lib/theme";
import type { ThemeOption, User } from "@/lib/types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<User>;
  signup: (username: string, password: string, displayName?: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<User | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const syncTheme = useCallback((pref?: ThemeOption) => {
    const target = pref ?? readStoredTheme();
    applyThemePreference(target);
  }, []);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const profile = await api.me();
      setUser(profile);
      syncTheme(profile.theme_preference);
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [syncTheme]);

  useEffect(() => {
    void refreshUser();

    const handleStorage = (event: StorageEvent) => {
      if (event.key === "color-scheme") {
        const stored = event.newValue;
        const theme: ThemeOption =
          stored === "light" || stored === "dark" || stored === "winter" ? stored : "system";
        applyThemePreference(theme);
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [refreshUser]);

  const login = useCallback(
    async (username: string, password: string): Promise<User> => {
      const res = await api.login(username, password);
      setStoredToken(res.access_token);
      setUser(res.user);
      syncTheme(res.user.theme_preference);
      return res.user;
    },
    [syncTheme],
  );

  const signup = useCallback(
    async (username: string, password: string, displayName?: string): Promise<User> => {
      const res = await api.signup(username, password, displayName);
      setStoredToken(res.access_token);
      setUser(res.user);
      syncTheme(res.user.theme_preference);
      return res.user;
    },
    [syncTheme],
  );

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await api.logout();
      }
    } catch {
      // Token may already be expired; clear locally regardless.
    } finally {
      setStoredToken(null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, signup, logout, refreshUser, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }
  return ctx;
}
