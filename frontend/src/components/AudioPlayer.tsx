"use client";

import React, { useEffect, useRef, useState } from "react";
import { Download, Pause, Play, RefreshCw, Volume2 } from "lucide-react";
import { api } from "@/lib/api";
import { VOICE_OPTIONS, type VoiceOption } from "@/lib/types";

interface AudioPlayerProps {
  sessionId: number;
  initialAudioUrl: string | null;
  initialVoice: VoiceOption | null;
  defaultVoice: VoiceOption;
  onAudioUpdated?: (audioUrl: string, voice: VoiceOption) => void;
}

function formatSeconds(val: number): string {
  if (!Number.isFinite(val) || val < 0) return "0:00";
  const mins = Math.floor(val / 60);
  const secs = Math.floor(val % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function AudioPlayer({
  sessionId,
  initialAudioUrl,
  initialVoice,
  defaultVoice,
  onAudioUpdated,
}: AudioPlayerProps) {
  const [voice, setVoice] = useState<VoiceOption>(initialVoice ?? defaultVoice);
  const [audioUrl, setAudioUrl] = useState<string | null>(initialAudioUrl);
  const [audioRevision, setAudioRevision] = useState(0);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [synthesizing, setSynthesizing] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState<number>(1);
  const [error, setError] = useState<string>("");

  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setAudioUrl(initialAudioUrl);
    setVoice(initialVoice ?? defaultVoice);
    setAudioRevision(0);
  }, [sessionId, initialAudioUrl, initialVoice, defaultVoice]);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    if (!audioUrl) {
      setBlobUrl(null);
      return undefined;
    }

    setLoadingAudio(true);
    setError("");
    api
      .fetchAudioBlobUrl(audioUrl)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setBlobUrl(url);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load narration audio.");
      })
      .finally(() => {
        if (active) setLoadingAudio(false);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [audioUrl, audioRevision]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed, blobUrl]);

  const handleSynthesize = async (regenerate: boolean) => {
    setSynthesizing(true);
    setError("");
    try {
      const res = await api.generateAudio(sessionId, voice, regenerate);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      setPlaying(false);
      setCurrentTime(0);
      setAudioUrl(res.audio_url);
      setAudioRevision((rev) => rev + 1);
      onAudioUpdated?.(res.audio_url, res.voice);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate narration.");
    } finally {
      setSynthesizing(false);
    }
  };

  const togglePlayback = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
    } else {
      el.pause();
    }
  };

  return (
    <div className="audio-panel" aria-label="Guided meditation audio player">
      <div className="audio-panel__row" style={{ justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
          <Volume2 size={18} aria-hidden="true" />
          <span style={{ fontWeight: 500 }}>Voice narration</span>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-xs)" }}>
          <label htmlFor={`voice-select-${sessionId}`} className="visually-hidden">
            Narrator voice
          </label>
          <select
            id={`voice-select-${sessionId}`}
            className="field__select"
            style={{ width: "auto", minHeight: "38px", paddingBlock: "0" }}
            value={voice}
            disabled={synthesizing}
            onChange={(e) => setVoice(e.target.value as VoiceOption)}
          >
            {VOICE_OPTIONS.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label} ({v.tone})
              </option>
            ))}
          </select>

          <button
            type="button"
            className="btn btn--app btn--primary"
            disabled={synthesizing}
            onClick={() => void handleSynthesize(Boolean(audioUrl))}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>
              {synthesizing
                ? "Creating audio..."
                : audioUrl
                  ? "Update audio"
                  : "Generate audio"}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert--error" role="alert">
          {error}
        </div>
      )}

      {blobUrl && (
        <>
          <audio
            ref={audioRef}
            src={blobUrl}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          />

          <div className="audio-panel__row">
            <button
              type="button"
              className="btn btn--app btn--primary"
              disabled={loadingAudio}
              onClick={togglePlayback}
              aria-label={playing ? "Pause narration" : "Play narration"}
            >
              {playing ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
              <span>{playing ? "Pause" : "Play"}</span>
            </button>

            <label htmlFor={`scrubber-${sessionId}`} className="visually-hidden">
              Audio timeline
            </label>
            <input
              id={`scrubber-${sessionId}`}
              type="range"
              className="audio-scrubber"
              min={0}
              max={duration || 100}
              step={0.5}
              value={currentTime}
              onChange={(e) => {
                const next = Number(e.target.value);
                setCurrentTime(next);
                if (audioRef.current) audioRef.current.currentTime = next;
              }}
            />

            <span className="tabular" style={{ fontSize: "var(--text-sm)", color: "var(--color-muted)" }}>
              {formatSeconds(currentTime)} / {formatSeconds(duration)}
            </span>

            <button
              type="button"
              className="btn btn--app"
              onClick={() => setSpeed((prev) => (prev === 1 ? 1.15 : prev === 1.15 ? 0.85 : 1))}
              aria-label="Toggle playback speed"
            >
              <span className="tabular">{speed}x</span>
            </button>

            <a
              className="btn btn--app"
              href={blobUrl}
              download={`mindful-meditation-${sessionId}.mp3`}
              aria-label="Download meditation audio"
            >
              <Download size={14} aria-hidden="true" />
              <span>Save</span>
            </a>
          </div>
        </>
      )}
    </div>
  );
}
