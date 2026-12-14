"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { BreathingInstrument } from "@/components/BreathingInstrument";
import type { MindfulnessSession } from "@/lib/types";

export default function BreathePage() {
  const { user } = useAuth();
  const [lastSaved, setLastSaved] = useState<MindfulnessSession | null>(null);

  return (
    <AppShell>
      <div className="sanctuary-wrap">
        <div className="app-page-head" style={{ marginBottom: 0 }}>
          <div>
            <h1>Breathing Timer</h1>
            <p style={{ marginTop: "var(--space-2xs)" }}>
              Runs locally in your browser with optional singing-bowl transition chimes. Press Escape at any time to pause.
            </p>
          </div>

          <Link href="/dashboard?type=breathing" className="btn btn--app">
            Breathing history
          </Link>
        </div>

        <BreathingInstrument
          compact={false}
          defaultChime={user?.ambient_chime ?? true}
          canSave={Boolean(user)}
          onSaved={(session) => setLastSaved(session)}
        />

        {lastSaved && (
          <p style={{ fontSize: "var(--text-sm)" }}>
            Logged {lastSaved.title}.{" "}
            <Link href="/dashboard" style={{ color: "var(--color-ink)", fontWeight: 500 }}>
              View in Overview
            </Link>
          </p>
        )}
      </div>
    </AppShell>
  );
}
