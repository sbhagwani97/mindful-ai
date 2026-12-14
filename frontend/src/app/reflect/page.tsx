"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, Square } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { api } from "@/lib/api";
import { isWinterActive, THEME_CHANGE_EVENT } from "@/lib/theme";
import { MOOD_OPTIONS, SEASONAL_MOODS, type MindfulnessSession, type ReflectionMessage } from "@/lib/types";

function ReflectContent() {
  const searchParams = useSearchParams();
  const threadParam = searchParams.get("thread");

  const [threads, setThreads] = useState<MindfulnessSession[]>([]);
  const [activeThread, setActiveThread] = useState<MindfulnessSession | null>(null);
  const [mood, setMood] = useState("Reflective");
  const [draft, setDraft] = useState("");
  const [pendingUserMsg, setPendingUserMsg] = useState<string>("");
  const [streamingReply, setStreamingReply] = useState<string>("");
  const [streaming, setStreaming] = useState(false);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [error, setError] = useState("");
  const [winterMode, setWinterMode] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const sync = () => setWinterMode(isWinterActive());
    sync();
    window.addEventListener(THEME_CHANGE_EVENT, sync);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, sync);
  }, []);

  const fetchThreads = useCallback(async () => {
    try {
      const res = await api.listSessions({ sessionType: "reflection", limit: 30 });
      setThreads(res.items);
      if (threadParam) {
        const match = res.items.find((t) => String(t.id) === threadParam);
        if (match) {
          setActiveThread(match);
          setMood(match.mood);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load reflection threads.");
    } finally {
      setLoadingThreads(false);
    }
  }, [threadParam]);

  useEffect(() => {
    void fetchThreads();
    return () => abortRef.current?.abort();
  }, [fetchThreads]);

  const handleStartNew = () => {
    abortRef.current?.abort();
    setStreaming(false);
    setActiveThread(null);
    setPendingUserMsg("");
    setStreamingReply("");
    setError("");
  };

  const sendMessage = async () => {
    const trimmed = draft.trim();
    if (!trimmed || streaming) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setDraft("");
    setPendingUserMsg(trimmed);
    setStreamingReply("");
    setStreaming(true);
    setError("");

    try {
      await api.streamSSE(
        "/api/ai/reflection/stream",
        {
          session_id: activeThread?.id ?? null,
          message: trimmed,
          mood,
        },
        {
          onChunk: (delta) => setStreamingReply((prev) => prev + delta),
          onSaved: (saved) => {
            setActiveThread(saved);
            setPendingUserMsg("");
            setStreamingReply("");
            setThreads((prev) => {
              const without = prev.filter((item) => item.id !== saved.id);
              return [saved, ...without];
            });
          },
          onError: (detail) => setError(detail),
        },
        controller.signal,
      );
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setError(err instanceof Error ? err.message : "Could not send reflection.");
      }
    } finally {
      setStreaming(false);
    }
  };

  const handleSend = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await sendMessage();
  };

  const renderedMessages: ReflectionMessage[] = activeThread?.messages ?? [];

  return (
    <AppShell>
      <div className="app-page-head">
        <div>
          <h1>Reflection Journal</h1>
          <p style={{ marginTop: "var(--space-2xs)" }}>
            Talk through a thought across multiple turns and revisit any saved thread.
          </p>
        </div>

        <button type="button" className="btn btn--app btn--primary" onClick={handleStartNew}>
          <Plus size={15} aria-hidden="true" />
          <span>New thread</span>
        </button>
      </div>

      <div className="studio-grid">
        <aside className="panel-surface" aria-label="Saved reflection threads">
          <h2>Recent threads</h2>
          {loadingThreads ? (
            <p style={{ marginTop: "var(--space-md)" }}>Loading threads…</p>
          ) : threads.length === 0 ? (
            <p style={{ marginTop: "var(--space-md)" }}>
              No reflections saved yet. Start your first thread on the right.
            </p>
          ) : (
            <div className="thread-list">
              {threads.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="thread-item"
                  aria-current={activeThread?.id === item.id ? "true" : undefined}
                  onClick={() => {
                    setActiveThread(item);
                    setMood(item.mood);
                    setError("");
                  }}
                >
                  <span style={{ fontWeight: 500, color: "var(--color-ink)" }}>{item.title}</span>
                  <span style={{ display: "flex", gap: "var(--space-sm)", fontSize: "var(--text-sm)", color: "var(--color-muted)" }}>
                    <span>{item.mood}</span>
                    <time dateTime={item.updated_at}>
                      {new Date(item.updated_at).toLocaleDateString()}
                    </time>
                  </span>
                </button>
              ))}
            </div>
          )}
        </aside>

        <section className="stream-reader" aria-label="Active reflection conversation">
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "var(--space-md)", alignItems: "center" }}>
            <h2>{activeThread ? activeThread.title : "New reflection"}</h2>

            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-xs)" }}>
              <label htmlFor="reflect-mood" className="field__label">
                Mood
              </label>
              <select
                id="reflect-mood"
                className="field__select"
                style={{ width: "auto", minHeight: "36px", paddingBlock: "0" }}
                value={mood}
                onChange={(e) => setMood(e.target.value)}
              >
                {(winterMode ? [...MOOD_OPTIONS, ...SEASONAL_MOODS] : MOOD_OPTIONS).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <div className="alert alert--error" role="alert">
              {error}
            </div>
          )}

          <div className="message-list">
            {renderedMessages.length === 0 && !pendingUserMsg && (
              <p>
                Write what is on your mind below. Mindful AI will reflect back calmly and ask one clarifying question to help you untangle it.
              </p>
            )}

            {renderedMessages.map((msg, idx) => (
              <div
                key={`${msg.created_at}-${idx}`}
                className={`message-entry ${msg.role === "assistant" ? "message-entry--assistant" : ""}`}
              >
                <div className="message-entry__role">
                  {msg.role === "user" ? "You" : "Mindful AI"}
                </div>
                <p style={{ color: "var(--color-ink)" }}>{msg.content}</p>
              </div>
            ))}

            {pendingUserMsg && (
              <div className="message-entry">
                <div className="message-entry__role">You</div>
                <p style={{ color: "var(--color-ink)" }}>{pendingUserMsg}</p>
              </div>
            )}

            {streamingReply && (
              <div className="message-entry message-entry--assistant" aria-live="polite">
                <div className="message-entry__role">Mindful AI</div>
                <p style={{ color: "var(--color-ink)" }}>{streamingReply}</p>
              </div>
            )}
          </div>

          <form onSubmit={(e) => void handleSend(e)} style={{ display: "flex", flexDirection: "column", gap: "var(--space-sm)" }}>
            <label htmlFor="reflection-draft" className="field__label">
              Your thoughts
            </label>
            <textarea
              id="reflection-draft"
              className="field__textarea"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendMessage();
                }
              }}
              placeholder="Share what feels heavy, unclear, or worth noticing today…"
              required
            />
            <div style={{ display: "flex", gap: "var(--space-sm)" }}>
              <button type="submit" className="btn btn--primary" disabled={streaming || !draft.trim()}>
                {streaming ? "Responding…" : activeThread ? "Reply" : "Start reflection"}
              </button>
              {streaming && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    abortRef.current?.abort();
                    setStreaming(false);
                  }}
                >
                  <Square size={14} aria-hidden="true" />
                  <span>Stop</span>
                </button>
              )}
            </div>
          </form>
        </section>
      </div>
    </AppShell>
  );
}

export default function ReflectPage() {
  return (
    <Suspense fallback={<div className="app-container"><p>Loading reflection journal…</p></div>}>
      <ReflectContent />
    </Suspense>
  );
}
