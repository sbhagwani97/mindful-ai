"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PracticeHeatmap } from "@/components/PracticeHeatmap";
import { SecurityNotice } from "@/components/SecurityNotice";
import { api } from "@/lib/api";
import { applyThemePreference, getResolvedSystemScheme } from "@/lib/theme";
import { VOICE_OPTIONS, type InsightsResponse, type ThemeOption, type VoiceOption } from "@/lib/types";

export default function SettingsPage() {
  const { user, setUser, logout } = useAuth();
  const router = useRouter();

  const [displayName, setDisplayName] = useState("");
  const [defaultVoice, setDefaultVoice] = useState<VoiceOption>("cedar");
  const [defaultDuration, setDefaultDuration] = useState(5);
  const [themePref, setThemePref] = useState<ThemeOption>("system");
  const [ambientChime, setAmbientChime] = useState(true);
  const [systemSchemeLabel, setSystemSchemeLabel] = useState<"light" | "dark">("dark");

  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsNotice, setPrefsNotice] = useState("");
  const [prefsError, setPrefsError] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPw, setSavingPw] = useState(false);
  const [pwNotice, setPwNotice] = useState("");
  const [pwError, setPwError] = useState("");

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [insights, setInsights] = useState<InsightsResponse | null>(null);

  useEffect(() => {
    setSystemSchemeLabel(getResolvedSystemScheme());
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setSystemSchemeLabel(mq.matches ? "dark" : "light");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.display_name);
    setDefaultVoice(user.default_voice);
    setDefaultDuration(user.default_duration_min);
    setThemePref(user.theme_preference);
    setAmbientChime(user.ambient_chime);
    api
      .getInsights()
      .then((res) => setInsights(res))
      .catch(() => {
        // Non-blocking profile summary fetch.
      });
  }, [user]);

  const handleSavePreferences = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSavingPrefs(true);
    setPrefsNotice("");
    setPrefsError("");
    try {
      const updated = await api.updatePreferences({
        display_name: displayName,
        default_voice: defaultVoice,
        default_duration_min: defaultDuration,
        theme_preference: themePref,
        ambient_chime: ambientChime,
      });
      setUser(updated);
      applyThemePreference(updated.theme_preference);
      setPrefsNotice("Preferences saved.");
    } catch (err) {
      setPrefsError(err instanceof Error ? err.message : "Could not save preferences.");
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSavingPw(true);
    setPwNotice("");
    setPwError("");
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setPwNotice("Password updated.");
    } catch (err) {
      setPwError(err instanceof Error ? err.message : "Could not update password.");
    } finally {
      setSavingPw(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeletingAccount(true);
    try {
      await api.deleteAccount();
      await logout();
      router.replace("/");
    } catch (err) {
      setPrefsError(err instanceof Error ? err.message : "Could not delete account.");
      setDeleteDialogOpen(false);
    } finally {
      setDeletingAccount(false);
    }
  };

  const themeOptions: ReadonlyArray<{
    id: ThemeOption;
    title: string;
    subtitle: string;
    previewClass: string;
    barClass: string;
  }> = [
    {
      id: "system",
      title: "System",
      subtitle: `Currently ${systemSchemeLabel === "dark" ? "Night" : "Dawn"}`,
      previewClass: "theme-swatch__preview--system",
      barClass: "theme-swatch__bar--system",
    },
    {
      id: "light",
      title: "Dawn",
      subtitle: "Warm paper & teal",
      previewClass: "theme-swatch__preview--dawn",
      barClass: "theme-swatch__bar--dawn",
    },
    {
      id: "dark",
      title: "Night",
      subtitle: "Blue-black & amber",
      previewClass: "theme-swatch__preview--night",
      barClass: "theme-swatch__bar--night",
    },
    {
      id: "winter",
      title: "Christmas",
      subtitle: "Pine, lights, snow & gold",
      previewClass: "theme-swatch__preview--winter",
      barClass: "theme-swatch__bar--winter",
    },
  ];

  const initial = (user?.display_name?.trim()[0] || "M").toUpperCase();

  return (
    <AppShell>
      <div className="settings-layout">
        <aside aria-label="Settings sections">
          <nav className="settings-nav">
            <a href="#profile" className="settings-nav__link">
              Profile & activity
            </a>
            <a href="#appearance" className="settings-nav__link">
              Appearance & defaults
            </a>
            <a href="#security" className="settings-nav__link">
              Password
            </a>
            <a href="#account" className="settings-nav__link">
              Account removal
            </a>
          </nav>
        </aside>

        <div className="settings-stack">
          <div className="app-page-head" style={{ marginBottom: 0 }}>
            <div>
              <h1>Profile & Settings</h1>
              <p style={{ marginTop: "var(--space-2xs)" }}>
                Your practice summary, appearance colourway, and account preferences.
              </p>
            </div>
          </div>

          <section id="profile" className="panel-surface" aria-label="Profile overview">
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
              <div className="profile-summary">
                <div className="profile-summary__identity">
                  <div className="profile-summary__avatar" aria-hidden="true">
                    {initial}
                  </div>
                  <div>
                    <h2>{user?.display_name}</h2>
                    <p style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-sm)", fontSize: "var(--text-sm)" }}>
                      <span>@{user?.username}</span>
                      {user?.created_at && (
                        <span>
                          Member since{" "}
                          {new Date(user.created_at).toLocaleDateString(undefined, {
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="profile-summary__metrics">
                  <div>
                    <div className="profile-summary__metric-value">{insights?.total_sessions ?? 0}</div>
                    <div className="profile-summary__metric-label">Sessions</div>
                  </div>
                  <div>
                    <div className="profile-summary__metric-value">{insights?.total_minutes ?? 0}</div>
                    <div className="profile-summary__metric-label">Minutes</div>
                  </div>
                  <div>
                    <div className="profile-summary__metric-value">{insights?.current_streak_days ?? 0}</div>
                    <div className="profile-summary__metric-label">Day streak</div>
                  </div>
                </div>
              </div>

              <PracticeHeatmap
                days={insights?.heatmap ?? []}
                compact
                embedded
                title="Recent consistency"
              />
            </div>
          </section>

          <form
            id="appearance"
            className="panel-surface"
            onSubmit={(e) => void handleSavePreferences(e)}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
              <div>
                <h2>Profile & Practice Defaults</h2>
                <p style={{ marginTop: "var(--space-2xs)", fontSize: "var(--text-sm)" }}>
                  Customize your display name, theme colourway, and meditation defaults.
                </p>
              </div>

              {prefsError && (
                <div className="alert alert--error" role="alert">
                  {prefsError}
                </div>
              )}
              {prefsNotice && (
                <div className="alert alert--success" role="status">
                  {prefsNotice}
                </div>
              )}

              <div className="field">
                <label className="field__label" htmlFor="settings-name">
                  Display name
                </label>
                <input
                  id="settings-name"
                  type="text"
                  className="field__input"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              </div>

              <div>
                <span className="field__label">Appearance</span>
                <div className="theme-swatch-grid" role="radiogroup" aria-label="Color theme">
                  {themeOptions.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      className="theme-swatch"
                      aria-checked={themePref === option.id}
                      onClick={() => {
                        setThemePref(option.id);
                        applyThemePreference(option.id);
                      }}
                    >
                      <div className={`theme-swatch__preview ${option.previewClass}`}>
                        <div className={`theme-swatch__bar ${option.barClass}`} />
                      </div>
                      <div>
                        <div style={{ fontWeight: 500, fontSize: "var(--text-sm)", color: "var(--color-ink)" }}>
                          {option.title}
                        </div>
                        <div style={{ fontSize: "0.8125rem", color: "var(--color-muted)" }}>
                          {option.subtitle}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "var(--space-md)" }}>
                <div className="field">
                  <label className="field__label" htmlFor="settings-voice">
                    Default voice
                  </label>
                  <select
                    id="settings-voice"
                    className="field__select"
                    value={defaultVoice}
                    onChange={(e) => setDefaultVoice(e.target.value as VoiceOption)}
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.label} ({v.tone})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label className="field__label" htmlFor="settings-duration">
                    Default length
                  </label>
                  <select
                    id="settings-duration"
                    className="field__select"
                    value={defaultDuration}
                    onChange={(e) => setDefaultDuration(Number(e.target.value))}
                  >
                    <option value={3}>3 minutes</option>
                    <option value={5}>5 minutes</option>
                    <option value={10}>10 minutes</option>
                  </select>
                </div>
              </div>

              <div className="toggle-row" onClick={() => setAmbientChime((prev) => !prev)}>
                <div>
                  <div style={{ fontWeight: 500, fontSize: "var(--text-sm)", color: "var(--color-ink)" }}>
                    Breathing transition chime
                  </div>
                  <div style={{ fontSize: "0.8125rem", color: "var(--color-muted)" }}>
                    Play a quiet synthesized singing bowl tone between breath phases.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={ambientChime}
                  aria-label="Toggle breathing transition chime"
                  className="toggle-switch"
                  data-checked={ambientChime ? "true" : "false"}
                  onClick={(e) => {
                    e.stopPropagation();
                    setAmbientChime((prev) => !prev);
                  }}
                >
                  <span className="toggle-switch__thumb" />
                </button>
              </div>

              <div>
                <button type="submit" className="btn btn--primary" disabled={savingPrefs}>
                  {savingPrefs ? "Saving…" : "Save preferences"}
                </button>
              </div>
            </div>
          </form>

          <form
            id="security"
            className="panel-surface"
            onSubmit={(e) => void handleChangePassword(e)}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
              <h2>Change Password</h2>

              <SecurityNotice />

              {pwError && (
                <div className="alert alert--error" role="alert">
                  {pwError}
                </div>
              )}
              {pwNotice && (
                <div className="alert alert--success" role="status">
                  {pwNotice}
                </div>
              )}

              <div className="field">
                <label className="field__label" htmlFor="current-password">
                  Current password
                </label>
                <input
                  id="current-password"
                  type="password"
                  autoComplete="current-password"
                  className="field__input"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label className="field__label" htmlFor="new-password">
                  New password
                </label>
                <span className="field__hint">At least 8 characters.</span>
                <input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  className="field__input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>

              <div>
                <button type="submit" className="btn btn--primary" disabled={savingPw}>
                  {savingPw ? "Updating…" : "Update password"}
                </button>
              </div>
            </div>
          </form>

          <section id="account" className="panel-surface" aria-labelledby="danger-zone-title">
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
              <h2 id="danger-zone-title">Delete Account</h2>
              <p>
                Permanently remove your profile, meditation history, reflection threads, and generated audio files.
              </p>
              <div>
                <button
                  type="button"
                  className="btn btn--danger"
                  onClick={() => setDeleteDialogOpen(true)}
                >
                  Delete account
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={deleteDialogOpen}
        title="Delete your account?"
        description="This action cannot be undone. All sessions and audio files will be permanently deleted."
        confirmLabel="Delete permanently"
        destructive
        busy={deletingAccount}
        onConfirm={handleDeleteAccount}
        onClose={() => setDeleteDialogOpen(false)}
      />
    </AppShell>
  );
}
