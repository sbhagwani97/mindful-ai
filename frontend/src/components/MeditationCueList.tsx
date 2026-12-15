import React from "react";

interface MeditationCueListProps {
  text: string;
  durationSeconds: number;
  streaming?: boolean;
  maxHeight?: string;
}

function formatOffset(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

export function MeditationCueList({
  text,
  durationSeconds,
  streaming = false,
  maxHeight,
}: MeditationCueListProps) {
  const cues = text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (cues.length <= 1) {
    return (
      <div className="stream-prose" style={maxHeight ? { maxHeight, overflowY: "auto" } : undefined}>
        {cues.map((line, idx) => (
          <p key={idx}>{line}</p>
        ))}
      </div>
    );
  }

  const endMarginSec = Math.min(10, Math.round(durationSeconds * 0.1));
  const spanSec = Math.max(60, durationSeconds - endMarginSec);

  return (
    <div
      className="cue-timeline"
      style={maxHeight ? { maxHeight, overflowY: "auto" } : undefined}
    >
      {cues.map((line, idx) => {
        const isFirst = idx === 0;
        const isLast = !streaming && idx === cues.length - 1;
        const offsetSec = isFirst
          ? 0
          : isLast
            ? spanSec
            : Math.round((spanSec * idx) / Math.max(1, cues.length - 1));
        const label = isFirst
          ? `${formatOffset(offsetSec)} · Opening`
          : isLast
            ? `${formatOffset(offsetSec)} · Closing`
            : formatOffset(offsetSec);

        return (
          <div key={idx} className="cue-item">
            <span className="cue-item__time tabular">{label}</span>
            <p className="cue-item__text">{line}</p>
          </div>
        );
      })}
    </div>
  );
}
