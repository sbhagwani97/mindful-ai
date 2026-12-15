"use client";

import React, { useEffect, useState } from "react";
import { Monitor, Snowflake } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { api } from "@/lib/api";
import { applyThemePreference, isWinterActive, THEME_CHANGE_EVENT } from "@/lib/theme";
import type { ThemeOption } from "@/lib/types";

export function SeasonToggle({ compactOnMobile = true }: { compactOnMobile?: boolean } = {}) {
  const { user, setUser } = useAuth();
  const [winter, setWinter] = useState(false);

  useEffect(() => {
    const sync = () => setWinter(isWinterActive());
    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-season"],
    });
    window.addEventListener(THEME_CHANGE_EVENT, sync);
    return () => {
      observer.disconnect();
      window.removeEventListener(THEME_CHANGE_EVENT, sync);
    };
  }, []);

  const selectTheme = async (nextTheme: ThemeOption) => {
    applyThemePreference(nextTheme);
    if (user) {
      try {
        const updated = await api.updatePreferences({ theme_preference: nextTheme });
        setUser(updated);
      } catch {
        // Local toggle already applied cleanly.
      }
    }
  };

  return (
    <div
      className={
        compactOnMobile
          ? "theme-switcher theme-switcher--compact-mobile"
          : "theme-switcher"
      }
      role="group"
      aria-label="Theme"
    >
      <button
        type="button"
        className="theme-switcher__btn"
        aria-pressed={!winter}
        aria-label="Use System theme"
        title="System theme (follows your device)"
        onClick={() => void selectTheme("system")}
      >
        <Monitor size={13} aria-hidden="true" />
        <span className="theme-switcher__label">System</span>
      </button>
      <button
        type="button"
        className="theme-switcher__btn theme-switcher__btn--winter"
        aria-pressed={winter}
        aria-label="Use Christmas theme"
        title="Christmas theme with lights and snow"
        onClick={() => void selectTheme("winter")}
      >
        <Snowflake size={13} aria-hidden="true" />
        <span className="theme-switcher__label">Christmas</span>
      </button>
    </div>
  );
}
