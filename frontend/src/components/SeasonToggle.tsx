"use client";

import React, { useEffect, useState } from "react";
import { Snowflake } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { api } from "@/lib/api";
import { applyThemePreference, isWinterActive, THEME_CHANGE_EVENT } from "@/lib/theme";
import type { ThemeOption } from "@/lib/types";

export function SeasonToggle() {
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

  const handleToggle = async () => {
    const nextTheme: ThemeOption = winter ? "system" : "winter";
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
    <button
      type="button"
      className="season-toggle"
      aria-pressed={winter}
      aria-label={winter ? "Switch off Christmas theme" : "Switch on Christmas theme"}
      title={winter ? "Christmas mode on — click to switch off" : "Enable Christmas theme with lights and snow"}
      onClick={() => void handleToggle()}
    >
      <Snowflake size={14} aria-hidden="true" />
      <span>Christmas</span>
    </button>
  );
}
