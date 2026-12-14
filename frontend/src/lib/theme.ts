import type { ThemeOption } from "./types";

const STORAGE_KEY = "color-scheme";
export const THEME_CHANGE_EVENT = "mindful-theme-change";

export function isHolidaySeason(now: Date = new Date()): boolean {
  const month = now.getMonth();
  const day = now.getDate();
  return month === 11 || (month === 0 && day <= 7);
}

export function readStoredTheme(): ThemeOption {
  if (typeof window === "undefined") return "system";
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val === "light" || val === "dark" || val === "winter" || val === "system") {
      return val;
    }
  } catch {
    // Ignore storage access errors in restricted browsing contexts.
  }
  return isHolidaySeason() ? "winter" : "system";
}

export function isWinterActive(): boolean {
  if (typeof document === "undefined") return isHolidaySeason();
  return document.documentElement.dataset.season === "winter";
}

export function applyThemePreference(theme: ThemeOption): void {
  if (typeof document === "undefined") return;
  const meta = document.querySelector('meta[name="color-scheme"]');

  if (theme === "winter") {
    document.documentElement.dataset.season = "winter";
    meta?.setAttribute("content", "dark");
  } else {
    delete document.documentElement.dataset.season;
    meta?.setAttribute("content", theme === "system" ? "light dark" : theme);
  }

  try {
    if (theme === "system" && !isHolidaySeason()) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, theme);
    }
  } catch {
    // Ignore storage errors.
  }

  window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, { detail: theme }));
}

export function getResolvedSystemScheme(): "light" | "dark" {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
