"use client";

import React, { useState } from "react";
import Link from "next/link";

const MODES = [
  {
    id: "meditation",
    label: "Meditation",
    heading: "Streamed scripts with MP3 voice narration",
    summary:
      "Describe how you feel and choose a duration. The meditation streams live word by word and saves with an on-demand voice track.",
    points: [
      "Tailored guided scripts with calm, natural prose pacing",
      "Six signature Mindful voices: Cedar, Claire, Solstice, Haven, Meadow, and Lumen",
      "Authenticated audio replay and MP3 download inside your history",
    ],
  },
  {
    id: "reflection",
    label: "Reflection",
    heading: "Multi-turn journaling without noise",
    summary:
      "Write through a tangled thought across back-and-forth turns. Each thread stays searchable and organized by mood.",
    points: [
      "Contextual follow-up dialogue saved per session thread",
      "Mood tagging with optional intensity tracking",
      "Fast search and type filtering across every saved entry",
    ],
  },
  {
    id: "breathing",
    label: "Breathing",
    heading: "Offline pacer with gentle transition chimes",
    summary:
      "Use Box 4-4-4-4, 4-7-8 Quiet, Coherent 5-5, or Double Inhale directly in the browser with no API call required.",
    points: [
      "Synthesized Web Audio chime on phase changes",
      "Keyboard Escape shortcut to pause at any moment",
      "Optional session logging to your daily streak and insights",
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
