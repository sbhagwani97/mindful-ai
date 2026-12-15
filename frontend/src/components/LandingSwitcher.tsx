"use client";

import React, { useState } from "react";
import Link from "next/link";

const MODES = [
  {
    id: "meditation",
    label: "Meditation",
    heading: "Guided sessions with calming voice narration",
    summary:
      "Share how you feel and choose a length. Your meditation unfolds live word by word, ready to read or listen to whenever you like.",
    points: [
      "Tailored guidance written in a calm, unhurried rhythm",
      "Six signature Mindful voices: Cedar, Claire, Solstice, Haven, Meadow, and Lumen",
      "Replay or save your audio sessions directly from your history",
    ],
  },
  {
    id: "reflection",
    label: "Reflection",
    heading: "Quiet journaling without the noise",
    summary:
      "Work through a busy mind at your own pace. Every conversation stays private, searchable, and organized by mood.",
    points: [
      "Thoughtful follow-up conversations saved as you go",
      "Mood check-ins with optional intensity tracking",
      "Easy search and filtering across every past entry",
    ],
  },
  {
    id: "breathing",
    label: "Breathing",
    heading: "Paced breathing with gentle singing-bowl chimes",
    summary:
      "Practice Box 4-4-4-4, 4-7-8 Quiet, Coherent 5-5, or Double Inhale instantly — no waiting, wherever you are.",
    points: [
      "Soft singing-bowl chime guiding each breath transition",
      "Press Escape to pause softly at any moment",
      "Optional logging to your daily streak and insights",
    ],
  },
] as const;

export function LandingSwitcher() {
  const [activeId, setActiveId] = useState<(typeof MODES)[number]["id"]>("meditation");
  const current = MODES.find((m) => m.id === activeId) ?? MODES[0];

  return (
    <div>
      <div className="switcher-bar" role="tablist" aria-label="Mindful AI practice modes">
        {MODES.map((mode) => (
          <button
            key={mode.id}
            type="button"
            role="tab"
            className="switcher-tab"
            aria-selected={activeId === mode.id}
            onClick={() => setActiveId(mode.id)}
          >
            {mode.label}
          </button>
        ))}
      </div>

      <div className="switcher-stage" role="tabpanel">
        <div>
          <h3>{current.heading}</h3>
          <p style={{ marginTop: "var(--space-md)" }}>{current.summary}</p>
          <div style={{ marginTop: "var(--space-lg)" }}>
            <Link href="/signup" className="btn btn--primary">
              Try {current.label.toLowerCase()}
            </Link>
          </div>
        </div>

        <ul className="switcher-stage__points">
          {current.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
