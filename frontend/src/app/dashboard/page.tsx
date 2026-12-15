"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MessageSquare, Sparkles, Trash2, Volume2, Wind, X } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AudioPlayer } from "@/components/AudioPlayer";
import { useAuth } from "@/components/AuthProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { MeditationCueList } from "@/components/MeditationCueList";
import { PracticeHeatmap } from "@/components/PracticeHeatmap";
import { api } from "@/lib/api";
import { isWinterActive, THEME_CHANGE_EVENT } from "@/lib/theme";
import type { InsightsResponse, MindfulnessSession, SessionType } from "@/lib/types";

const TYPE_FILTERS: ReadonlyArray<{ value: SessionType | ""; label: string }> = [
  { value: "", label: "All" },
  { value: "meditation", label: "Meditations" },
  { value: "reflection", label: "Reflections" },
  { value: "breathing", label: "Breathing" },
];

function timeGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return "Good morning";
  if (hr < 18) return "Good afternoon";
  return "Good evening";
}

function DashboardContent() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const typeParam = (searchParams.get("type") ?? "") as SessionType | "";
  const queryParam = searchParams.get("q") ?? "";

  const [searchInput, setSearchInput] = useState(queryParam);
  const [insights, setInsights] = useState<InsightsResponse | null>(null);
  const [sessions, setSessions] = useState<MindfulnessSession[]>([]);
  const [totalSessions, setTotalSessions] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedSession, setSelectedSession] = useState<MindfulnessSession | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MindfulnessSession | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [winterMode, setWinterMode] = useState(false);

  const detailDialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const sync = () => setWinterMode(isWinterActive());
    sync();
    window.addEventListener(THEME_CHANGE_EVENT, sync);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, sync);
  }, []);

  const updateFilters = useCallback(
    (nextType: SessionType | "", nextQuery: string) => {
      const params = new URLSearchParams();
      if (nextType) params.set("type", nextType);
      if (nextQuery.trim()) params.set("q", nextQuery.trim());
      const qs = params.toString();
      router.replace(`/dashboard${qs ? `?${qs}` : ""}`, { scroll: false });
    },
    [router],
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [insRes, sessRes] = await Promise.all([
        api.getInsights(),
        api.listSessions({ sessionType: typeParam, q: queryParam, limit: 40 }),
      ]);
      setInsights(insRes);
      setSessions(sessRes.items);
      setTotalSessions(sessRes.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your mindfulness history.");
    } finally {
      setLoading(false);
    }
  }, [typeParam, queryParam]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const dialog = detailDialogRef.current;
    if (!dialog) return;
    if (selectedSession && !dialog.open) {
      dialog.showModal();
    } else if (!selectedSession && dialog.open) {
      dialog.close();
    }
  }, [selectedSession]);

  const maxTypeCount = useMemo(() => {
    if (!insights) return 1;
    return Math.max(
      1,
      insights.by_type.meditation ?? 0,
      insights.by_type.reflection ?? 0,
      insights.by_type.breathing ?? 0,
    );
  }, [insights]);

  const maxMoodCount = useMemo(() => {
    if (!insights?.mood_counts.length) return 1;
    return Math.max(1, ...insights.mood_counts.map((m) => m.count));
  }, [insights]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteSession(deleteTarget.id);
      if (selectedSession?.id === deleteTarget.id) {
        setSelectedSession(null);
      }
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete session.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppShell>
      <div className="app-page-head">
        <div>
          <h1>
            {winterMode ? "Warm winter wishes" : timeGreeting()}, {user?.display_name}
          </h1>
          <p style={{ marginTop: "var(--space-2xs)" }}>
            {winterMode
              ? "Take a quiet pause for year-end reflection, breathwork, or a calm meditation."
              : "Choose a practice or revisit your recent sessions."}
          </p>
        </div>
      </div>

      <section aria-label="Quick launch" className="quick-launch-grid">
        <Link href="/meditate" className="quick-launch-card">
          <div className="quick-launch-card__icon">
            <Sparkles size={18} aria-hidden="true" />
          </div>
          <div>
            <h3>Guided Meditation</h3>
            <p style={{ fontSize: "var(--text-sm)" }}>Guided session with voice narration</p>
          </div>
        </Link>

        <Link href="/reflect" className="quick-launch-card">
          <div className="quick-launch-card__icon">
            <MessageSquare size={18} aria-hidden="true" />
          </div>
          <div>
            <h3>Reflection Journal</h3>
            <p style={{ fontSize: "var(--text-sm)" }}>Talk through what is on your mind</p>
          </div>
        </Link>

        <Link href="/breathe" className="quick-launch-card">
          <div className="quick-launch-card__icon">
            <Wind size={18} aria-hidden="true" />
          </div>
          <div>
            <h3>Breathing Timer</h3>
            <p style={{ fontSize: "var(--text-sm)" }}>Calm breathing rhythms and chimes</p>
          </div>
        </Link>
      </section>

      {error && (
        <div className="alert alert--error" role="alert" style={{ marginBottom: "var(--space-lg)" }}>
          {error}{" "}
          <button
            type="button"
            className="btn btn--app btn--ghost"
            onClick={() => void loadData()}
          >
            Retry
          </button>
        </div>
      )}

      {loading && !insights ? (
        <p>Loading your insights and history…</p>
      ) : (
        <>
          <section aria-label="Practice summary" className="stats-ledger">
            <div className="stat-cell">
              <div className="stat-cell__value">{insights?.total_sessions ?? 0}</div>
              <div className="stat-cell__label">Total sessions</div>
            </div>
            <div className="stat-cell">
              <div className="stat-cell__value">{insights?.total_minutes ?? 0}</div>
              <div className="stat-cell__label">Mindful minutes</div>
            </div>
            <div className="stat-cell">
              <div className="stat-cell__value">{insights?.current_streak_days ?? 0}</div>
              <div className="stat-cell__label">Current day streak</div>
            </div>
            <div className="stat-cell">
              <div className="stat-cell__value">{insights?.longest_streak_days ?? 0}</div>
              <div className="stat-cell__label">Longest streak</div>
            </div>
          </section>

          <PracticeHeatmap days={insights?.heatmap ?? []} title="Practice consistency" />

          <section className="insights-grid" aria-label="Practice mix and moods">
            <div className="panel-surface">
              <h2>Practice mix</h2>
              <p style={{ marginTop: "var(--space-2xs)" }}>
                Distribution across meditations, reflections, and breathing sessions.
              </p>
              <div className="mood-meter-list">
                {(
                  [
                    { key: "meditation", label: "Guided Meditation" },
                    { key: "reflection", label: "Reflection Journal" },
                    { key: "breathing", label: "Breathing Timer" },
                  ] as const
                ).map((entry) => {
                  const count = insights?.by_type[entry.key] ?? 0;
                  const widthPct = count === 0 ? 0 : Math.max(10, Math.round((count / maxTypeCount) * 100));
                  return (
                    <div key={entry.key} className="mood-meter-row">
                      <div className="mood-meter-row__head">
                        <span>{entry.label}</span>
                        <span className="tabular" style={{ color: "var(--color-muted)" }}>
                          {count}
                        </span>
                      </div>
                      <div className="mood-meter-track">
                        <div className="mood-meter-fill" style={{ width: `${widthPct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="panel-surface">
              <h2>Frequent moods</h2>
              <p style={{ marginTop: "var(--space-2xs)" }}>
                Patterns tagged across your sessions.
              </p>

              {!insights?.mood_counts.length ? (
                <p style={{ marginTop: "var(--space-lg)" }}>
                  Log a session to see your mood breakdown here.
                </p>
              ) : (
                <div className="mood-meter-list">
                  {insights.mood_counts.map((item) => {
                    const widthPct = Math.max(12, Math.round((item.count / maxMoodCount) * 100));
                    return (
                      <div key={item.mood} className="mood-meter-row">
                        <div className="mood-meter-row__head">
                          <span>{item.mood}</span>
                          <span className="tabular" style={{ color: "var(--color-muted)" }}>
                            {item.count}
                          </span>
                        </div>
                        <div className="mood-meter-track">
                          <div className="mood-meter-fill" style={{ width: `${widthPct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          <section aria-label="Session history">
            <div className="filter-toolbar">
              <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-xs)" }} role="group" aria-label="Filter by session type">
                {TYPE_FILTERS.map((f) => (
                  <button
                    key={f.value || "all"}
                    type="button"
                    className="chip"
                    aria-pressed={typeParam === f.value}
                    onClick={() => updateFilters(f.value, searchInput)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updateFilters(typeParam, searchInput);
                }}
                style={{ display: "flex", gap: "var(--space-xs)", alignItems: "center" }}
              >
                <label htmlFor="history-search" className="visually-hidden">
                  Search sessions
                </label>
                <input
                  id="history-search"
                  type="search"
                  className="field__input"
                  style={{ minHeight: "36px", width: "16rem" }}
                  placeholder="Search mood, title, or notes"
                  value={searchInput}
                  onChange={(e) => {
                    setSearchInput(e.target.value);
                    if (e.target.value === "") {
                      updateFilters(typeParam, "");
                    }
                  }}
                />
                <button type="submit" className="btn btn--app">
                  Search
                </button>
              </form>
            </div>

            {sessions.length === 0 ? (
              <div className="panel-surface">
                <h3>No sessions match yet</h3>
                <p style={{ marginTop: "var(--space-xs)" }}>
                  Start a guided meditation, reflection thread, or breathing timer to build your log.
                </p>
              </div>
            ) : (
              <div className="history-rows">
                {sessions.map((item) => (
                  <article key={item.id} className="history-row">
                    <div className="history-row__main">
                      <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
                        <h3>{item.title}</h3>
                        {item.audio_url && <Volume2 size={15} aria-label="Has voice audio" />}
                      </div>
                      <div className="history-row__meta">
                        <span>{item.session_type}</span>
                        <span>{item.mood}</span>
                        <span>{Math.max(1, Math.round(item.duration_seconds / 60))} min</span>
                        <time dateTime={item.created_at}>
                          {new Date(item.created_at).toLocaleString()}
                        </time>
                      </div>
                    </div>

                    <div className="history-row__actions">
                      <button
                        type="button"
                        className="btn btn--app"
                        onClick={() => setSelectedSession(item)}
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        className="btn btn--app btn--ghost"
                        aria-label={`Delete ${item.title}`}
                        onClick={() => setDeleteTarget(item)}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {totalSessions > sessions.length && (
              <p style={{ marginTop: "var(--space-md)", fontSize: "var(--text-sm)" }}>
                Showing {sessions.length} of {totalSessions} matching sessions.
              </p>
            )}
          </section>
        </>
      )}

      <dialog
        ref={detailDialogRef}
        aria-labelledby="session-detail-title"
        style={{ maxWidth: "46rem" }}
        onClose={() => setSelectedSession(null)}
      >
        {selectedSession && (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-md)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "var(--space-md)" }}>
              <div>
                <h2 id="session-detail-title">{selectedSession.title}</h2>
                <div className="history-row__meta" style={{ marginTop: "var(--space-2xs)" }}>
                  <span>{selectedSession.session_type}</span>
                  <span>{selectedSession.mood}</span>
                  <time dateTime={selectedSession.created_at}>
                    {new Date(selectedSession.created_at).toLocaleString()}
                  </time>
                </div>
              </div>

              <button
                type="button"
                className="btn btn--app btn--ghost"
                aria-label="Close session detail"
                onClick={() => setSelectedSession(null)}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            {selectedSession.session_type === "meditation" && user && (
              <AudioPlayer
                sessionId={selectedSession.id}
                initialAudioUrl={selectedSession.audio_url}
                initialVoice={selectedSession.voice}
                defaultVoice={user.default_voice}
                onAudioUpdated={(audioUrl, voice) => {
                  setSelectedSession((prev) =>
                    prev ? { ...prev, audio_url: audioUrl, voice } : prev,
                  );
                  setSessions((prev) =>
                    prev.map((s) =>
                      s.id === selectedSession.id ? { ...s, audio_url: audioUrl, voice } : s,
                    ),
                  );
                }}
              />
            )}

            {selectedSession.messages.length > 0 ? (
              <div className="message-list" style={{ maxHeight: "24rem", overflowY: "auto" }}>
                {selectedSession.messages.map((m, idx) => (
                  <div
                    key={`${m.created_at}-${idx}`}
                    className={`message-entry ${m.role === "assistant" ? "message-entry--assistant" : ""}`}
                  >
                    <div className="message-entry__role">
                      {m.role === "user" ? "You" : "Mindful AI"}
                    </div>
                    <p style={{ color: "var(--color-ink)" }}>{m.content}</p>
                  </div>
                ))}
              </div>
            ) : selectedSession.session_type === "meditation" ? (
              <MeditationCueList
                text={selectedSession.ai_response}
                durationSeconds={selectedSession.duration_seconds}
                maxHeight="24rem"
              />
            ) : (
              <div className="stream-prose" style={{ maxHeight: "24rem", overflowY: "auto" }}>
                {selectedSession.ai_response.split(/\n+/).map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "var(--space-sm)" }}>
              {selectedSession.session_type === "reflection" ? (
                <Link
                  href={`/reflect?thread=${selectedSession.id}`}
                  className="btn btn--app btn--primary"
                >
                  Continue thread
                </Link>
              ) : (
                <span />
              )}
              <button
                type="button"
                className="btn btn--app"
                onClick={() => setSelectedSession(null)}
              >
                Close
              </button>
            </div>
          </div>
        )}
      </dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this session?"
        description="This permanently removes the session text and any generated audio file."
        confirmLabel="Delete session"
        destructive
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="app-container"><p>Loading dashboard…</p></div>}>
      <DashboardContent />
    </Suspense>
  );
}
