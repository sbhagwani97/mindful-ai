export interface BreathPhase {
  label: "Inhale" | "Hold" | "Exhale" | "Rest";
  seconds: number;
  scale: number;
}

export interface BreathingPattern {
  id: string;
  name: string;
  summary: string;
  phases: BreathPhase[];
}

export const BREATHING_PATTERNS: readonly BreathingPattern[] = [
  {
    id: "box",
    name: "Box 4-4-4-4",
    summary: "Even cadence for steadying focus before work or sleep.",
    phases: [
      { label: "Inhale", seconds: 4, scale: 1.24 },
      { label: "Hold", seconds: 4, scale: 1.24 },
      { label: "Exhale", seconds: 4, scale: 0.88 },
      { label: "Rest", seconds: 4, scale: 0.88 },
    ],
  },
  {
    id: "478",
    name: "4-7-8 Quiet",
    summary: "Extended exhale pattern for winding down at night.",
    phases: [
      { label: "Inhale", seconds: 4, scale: 1.24 },
      { label: "Hold", seconds: 7, scale: 1.24 },
      { label: "Exhale", seconds: 8, scale: 0.86 },
    ],
  },
  {
    id: "coherent",
    name: "Coherent 5-5",
    summary: "Smooth six-breaths-per-minute rhythm without holds.",
    phases: [
      { label: "Inhale", seconds: 5, scale: 1.22 },
      { label: "Exhale", seconds: 5, scale: 0.88 },
    ],
  },
  {
    id: "sigh",
    name: "Double Inhale",
    summary: "Physiological sigh to release acute chest tension.",
    phases: [
      { label: "Inhale", seconds: 3, scale: 1.18 },
      { label: "Hold", seconds: 1, scale: 1.26 },
      { label: "Exhale", seconds: 6, scale: 0.86 },
    ],
  },
];

let sharedAudioCtx: AudioContext | null = null;

export function playSoftChime(frequency = 432): void {
  if (typeof window === "undefined") return;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return;

  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx.state === "suspended") {
      void sharedAudioCtx.resume();
    }

    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const overtone = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(frequency, now);
    overtone.type = "sine";
    overtone.frequency.setValueAtTime(frequency * 2, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);

    osc.connect(gain);
    overtone.connect(gain);
    gain.connect(sharedAudioCtx.destination);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 1.15);
    overtone.stop(now + 1.15);
  } catch {
    // Web Audio may be unavailable in headless or muted browsers.
  }
}
