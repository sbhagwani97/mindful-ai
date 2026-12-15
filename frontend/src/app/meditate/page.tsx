"use client";

import React, { useEffect, useRef, useState } from "react";
import { Square } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AudioPlayer } from "@/components/AudioPlayer";
import { MeditationCueList } from "@/components/MeditationCueList";
import { useAuth } from "@/components/AuthProvider";
import { api } from "@/lib/api";
import { isWinterActive, THEME_CHANGE_EVENT } from "@/lib/theme";
import { MOOD_OPTIONS, SEASONAL_MOODS, VOICE_OPTIONS, type MindfulnessSession, type VoiceOption } from "@/lib/types";

const DURATION_OPTIONS = [3, 5, 10] as const;

export default function MeditatePage() {
  const { user } = useAuth();
  const [mood, setMood] = useState("Restless");
  const [intensity, setIntensity] = useState(3);
  const [focusNote, setFocusNote] = useState("");
  const [durationMin, setDurationMin] = useState(5);
  const [voice, setVoice] = useState<VoiceOption>("cedar");

  const [streaming, setStreaming] = useState(false);
  const [streamedText, setStreamedText] = useState("");
  const [savedSession, setSavedSession] = useState<MindfulnessSession | null>(null);
  const [error, setError] = useState("");
  const [winterMode, setWinterMode] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const sync = () => setWinterMode(isWinterActive());
    sync();
    window.addEventListener(THEME_CHANGE_EVENT, sync);
    return () => window.removeEventListener(THEME_CHANGE_EVENT, sync);
  }, []);

  useEffect(() => {
    if (user) {
      setVoice(user.default_voice);
      setDurationMin(user.default_duration_min);
    }
  }, [user]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleGenerate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStreaming(true);
    setStreamedText("");
    setSavedSession(null);
    setError("");

    try {
      await api.streamSSE(
        "/api/ai/meditation/stream",
        {
          mood,
          mood_intensity: intensity,
          focus_note: focusNote,
          duration_min: durationMin,
          voice,
        },
        {
          onChunk: (delta) => setStreamedText((prev) => prev + delta),
          onSaved: (session) => setSavedSession(session),
          onError: (detail) => setError(detail),
        },
        controller.signal,
      );
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setError(err instanceof Error ? err.message : "Could not generate meditation.");
      }
    } finally {
      setStreaming(false);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
    setStreaming(false);
  };

  const displayBody = savedSession?.ai_response ?? streamedText;

  return (
    <AppShell>
      <div className="app-page-head">
        <div>
          <h1>Guided Meditation</h1>
          <p style={{ marginTop: "var(--space-2xs)" }}>
            Receive spaced one-line cues separated by long quiet pauses, with calm spoken voice audio.
          </p>
        </div>
      </div>

      <div className="studio-grid">
        <form className="panel-surface" onSubmit={(e) => void handleGenerate(e)}>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-lg)" }}>
            <div>
              <span className="field__label">How are you arriving today?</span>
              <div className="preset-strip" style={{ marginTop: "var(--space-xs)" }} role="group" aria-label="Mood selection">
                {(winterMode ? [...MOOD_OPTIONS, ...SEASONAL_MOODS] : MOOD_OPTIONS).map((item) => (
                  <button
                    key={item}
                    type="button"
                    className="chip"
                    aria-pressed={mood === item}
                    onClick={() => setMood(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="meditation-intensity">
                Intensity ({intensity} of 5)
              </label>
              <input
                id="meditation-intensity"
                type="range"
                min={1}
                max={5}
                step={1}
                value={intensity}
                onChange={(e) => setIntensity(Number(e.target.value))}
                style={{ accentColor: "var(--color-accent)" }}
              />
            </div>

            <div>
              <span className="field__label">Length</span>
              <div className="preset-strip" style={{ marginTop: "var(--space-xs)" }} role="group" aria-label="Meditation duration">
                {DURATION_OPTIONS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    className="chip"
                    aria-pressed={durationMin === mins}
                    onClick={() => setDurationMin(mins)}
                  >
                    {mins} min
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="meditation-voice">
                Narrator voice
              </label>
              <select
                id="meditation-voice"
                className="field__select"
                value={voice}
                onChange={(e) => setVoice(e.target.value as VoiceOption)}
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} ({v.tone})
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="meditation-note">
                What would help right now? (optional)
              </label>
              <textarea
                id="meditation-note"
                className="field__textarea"
                value={focusNote}
                onChange={(e) => setFocusNote(e.target.value)}
                placeholder="Unwinding after a long screen day, easing shoulder tension…"
              />
            </div>

            <div style={{ display: "flex", gap: "var(--space-sm)" }}>
              <button type="submit" className="btn btn--primary" disabled={streaming}>
                {streaming ? "Writing meditation…" : "Generate meditation"}
              </button>
              {streaming && (
                <button type="button" className="btn" onClick={handleStop}>
                  <Square size={14} aria-hidden="true" />
                  <span>Stop</span>
                </button>
              )}
            </div>
          </div>
        </form>

        <section className="stream-reader" aria-live="polite" aria-label="Meditation script">
          {error && (
            <div className="alert alert--error" role="alert">
              {error}
            </div>
          )}

          {!displayBody && !streaming && !error && (
            <div>
              <h2>Ready when you are</h2>
              <p style={{ marginTop: "var(--space-xs)" }}>
                Select how you feel and press Generate meditation. Calm one-line cues appear here with spacious quiet pauses between each prompt.
              </p>
            </div>
          )}

          {displayBody && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "var(--space-md)" }}>
                <h2>{savedSession ? savedSession.title : `${mood} meditation`}</h2>
                {savedSession && (
                  <span style={{ fontSize: "var(--text-sm)", color: "var(--color-muted)" }}>
                    Saved
                  </span>
                )}
              </div>

              <MeditationCueList
                text={displayBody}
                durationSeconds={savedSession?.duration_seconds ?? durationMin * 60}
                streaming={streaming}
              />
            </>
          )}

          {savedSession && user && (
            <AudioPlayer
              sessionId={savedSession.id}
              initialAudioUrl={savedSession.audio_url}
              initialVoice={savedSession.voice}
              defaultVoice={voice}
              onAudioUpdated={(audioUrl, nextVoice) =>
                setSavedSession((prev) =>
                  prev ? { ...prev, audio_url: audioUrl, voice: nextVoice } : prev,
                )
              }
            />
          )}
        </section>
      </div>
    </AppShell>
  );
}
