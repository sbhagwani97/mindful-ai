"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { BREATHING_PATTERNS, playSoftChime } from "@/lib/breathing";
import { api } from "@/lib/api";
import { MOOD_OPTIONS, type MindfulnessSession } from "@/lib/types";

interface BreathingInstrumentProps {
  compact?: boolean;
  defaultChime?: boolean;
  canSave?: boolean;
  onSaved?: (session: MindfulnessSession) => void;
}

const DURATION_CHOICES = [120, 180, 300, 600] as const;

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function BreathingInstrument({
  compact = false,
  defaultChime = true,
  canSave = false,
  onSaved,
}: BreathingInstrumentProps) {
  const [patternId, setPatternId] = useState<string>(BREATHING_PATTERNS[0].id);
  const [targetSeconds, setTargetSeconds] = useState<number>(180);
  const [chimeEnabled, setChimeEnabled] = useState<boolean>(defaultChime);
  const [running, setRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [phaseElapsed, setPhaseElapsed] = useState(0);
  const [cyclesCompleted, setCyclesCompleted] = useState(0);
  const [mood, setMood] = useState<string>("Grounded");
  const [note, setNote] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>("");

  const pattern = useMemo(
    () => BREATHING_PATTERNS.find((p) => p.id === patternId) ?? BREATHING_PATTERNS[0],
    [patternId],
  );
  const activeIndex = phaseIndex % pattern.phases.length;
  const currentPhase = pattern.phases[activeIndex];
  const remainingInPhase = Math.max(1, currentPhase.seconds - phaseElapsed);

  const phaseIndexRef = useRef(phaseIndex);
  const phaseElapsedRef = useRef(phaseElapsed);
  const elapsedRef = useRef(elapsedSeconds);
  const chimeRef = useRef(chimeEnabled);
  phaseIndexRef.current = phaseIndex;
  phaseElapsedRef.current = phaseElapsed;
  elapsedRef.current = elapsedSeconds;
  chimeRef.current = chimeEnabled;

  const stopSession = useCallback(() => {
    setRunning(false);
  }, []);

  const resetSession = useCallback(() => {
    setRunning(false);
    setElapsedSeconds(0);
    setPhaseIndex(0);
    setPhaseElapsed(0);
    setCyclesCompleted(0);
    setStatusMessage("");
  }, []);

  useEffect(() => {
    if (!running) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        stopSession();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    const timer = window.setInterval(() => {
      const nextElapsed = elapsedRef.current + 1;
      setElapsedSeconds(nextElapsed);

      if (!compact && nextElapsed >= targetSeconds) {
        setRunning(false);
        if (chimeRef.current) playSoftChime(528);
        return;
      }

      const activePhase = pattern.phases[phaseIndexRef.current % pattern.phases.length];
      const nextPhaseElapsed = phaseElapsedRef.current + 1;

      if (nextPhaseElapsed >= activePhase.seconds) {
        const nextIdx = (phaseIndexRef.current + 1) % pattern.phases.length;
        if (nextIdx === 0) {
          setCyclesCompleted((prev) => prev + 1);
        }
        setPhaseIndex(nextIdx);
        setPhaseElapsed(0);
        if (chimeRef.current) {
          playSoftChime(nextIdx === 0 ? 528 : 432);
        }
      } else {
        setPhaseElapsed(nextPhaseElapsed);
      }
    }, 1000);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [running, pattern, targetSeconds, compact, stopSession]);

  const handleToggleRun = () => {
    setStatusMessage("");
    if (!running && chimeEnabled) {
      playSoftChime(528);
    }
    setRunning((prev) => !prev);
  };

  const handleSelectPattern = (id: string) => {
    setPatternId(id);
    setRunning(false);
    setElapsedSeconds(0);
    setPhaseIndex(0);
    setPhaseElapsed(0);
    setCyclesCompleted(0);
    setStatusMessage("");
  };

  const handleSaveSession = async () => {
    if (!canSave || elapsedSeconds < 10) return;
    setSaving(true);
    setStatusMessage("");
    try {
      const saved = await api.saveBreathingSession({
        pattern: pattern.name,
        duration_seconds: elapsedSeconds,
        cycles_completed: Math.max(1, cyclesCompleted),
        mood,
        note,
      });
      setStatusMessage("Session saved to your history.");
      onSaved?.(saved);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Could not save session.");
    } finally {
      setSaving(false);
    }
  };

  const orbScale = running ? currentPhase.scale : 1;
  const statusLabel = running ? currentPhase.label : elapsedSeconds > 0 ? "Paused" : "Ready";
  const phaseDurationCss = running ? `${currentPhase.seconds * 1000}ms` : "350ms";

  return (
    <div className="instrument-panel" aria-label="Interactive breathing pacer">
      <div className="instrument-panel__head">
        <span className="instrument-panel__title">{pattern.name}</span>

        <div className="instrument-panel__tools">
          <span className="instrument-panel__readout tabular">
            {compact
              ? `${formatClock(elapsedSeconds)} elapsed`
              : `${formatClock(elapsedSeconds)} / ${formatClock(targetSeconds)}`}
          </span>

          <button
            type="button"
            className="btn btn--app btn--ghost"
            aria-pressed={chimeEnabled}
            onClick={() => setChimeEnabled((prev) => !prev)}
            aria-label={chimeEnabled ? "Mute transition chime" : "Enable transition chime"}
            title={chimeEnabled ? "Chime on" : "Chime off"}
          >
            {chimeEnabled ? <Volume2 size={15} aria-hidden="true" /> : <VolumeX size={15} aria-hidden="true" />}
          </button>

          <button
            type="button"
            className="btn btn--app btn--ghost"
            onClick={resetSession}
            aria-label="Reset breathing session"
            title="Reset"
          >
            <RotateCcw size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="preset-strip" role="group" aria-label="Breathing cadence presets">
        {BREATHING_PATTERNS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="chip"
            aria-pressed={pattern.id === item.id}
            onClick={() => handleSelectPattern(item.id)}
          >
            {item.name}
          </button>
        ))}
      </div>

      <div className="pacer-well">
        <div className="pacer-stage">
          <div className="pacer-dial" aria-hidden="true">
            <div
              className="pacer-orb"
              style={
                {
                  transform: `scale(${orbScale})`,
                  "--phase-dur": phaseDurationCss,
                } as React.CSSProperties
              }
            >
              <span className="pacer-orb__seconds tabular">{remainingInPhase}s</span>
            </div>
          </div>

          <div className="pacer-info">
            <div className="pacer-phase" role="status" aria-live="polite">
              {statusLabel}
            </div>
            <p>{pattern.summary}</p>
            <span className="field__hint tabular">
              {cyclesCompleted} {cyclesCompleted === 1 ? "cycle" : "cycles"} completed
            </span>
          </div>
        </div>

        <div className="cadence-rail" aria-label="Cycle cadence">
          {pattern.phases.map((p, idx) => (
            <div
              key={`${p.label}-${idx}`}
              className="cadence-rail__seg"
              data-active={running && idx === activeIndex ? "true" : "false"}
            >
              <div className="cadence-rail__bar" />
              <span className="cadence-rail__label">
                {p.label} {p.seconds}s
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="instrument-footer">
        <button
          type="button"
          className={`btn btn--primary ${compact ? "btn--block" : ""}`}
          onClick={handleToggleRun}
        >
          {running ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
          <span>{running ? "Pause" : elapsedSeconds > 0 ? "Resume" : "Start"}</span>
        </button>

        {!compact && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-xs)" }} role="group" aria-label="Target duration">
            {DURATION_CHOICES.map((sec) => (
              <button
                key={sec}
                type="button"
                className="chip"
                aria-pressed={targetSeconds === sec}
                onClick={() => setTargetSeconds(sec)}
              >
                {sec / 60} min
              </button>
            ))}
          </div>
        )}
      </div>

      {!compact && canSave && (
        <div
          style={{
            marginTop: "var(--space-xs)",
            paddingTop: "var(--space-lg)",
            borderTop: "var(--rule-hair) solid var(--color-rule)",
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-md)",
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-md)", alignItems: "flex-end" }}>
            <div className="field" style={{ minWidth: "11rem" }}>
              <label className="field__label" htmlFor="breathe-mood">
                After-session mood
              </label>
              <select
                id="breathe-mood"
                className="field__select"
                value={mood}
                onChange={(e) => setMood(e.target.value)}
              >
                {MOOD_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="field" style={{ flex: "1 1 14rem" }}>
              <label className="field__label" htmlFor="breathe-note">
                Short note (optional)
              </label>
              <input
                id="breathe-note"
                type="text"
                className="field__input"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Morning reset before deep work"
              />
            </div>

            <button
              type="button"
              className="btn btn--primary"
              disabled={saving || elapsedSeconds < 10}
              onClick={() => void handleSaveSession()}
            >
              {saving ? "Saving…" : "Log session"}
            </button>
          </div>
          {elapsedSeconds < 10 && (
            <span className="field__hint">Practice for at least 10 seconds to log this session.</span>
          )}
          {statusMessage && (
            <div className="alert alert--info" role="status">
              {statusMessage}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
