"use client";

import React, { useEffect, useRef, useState } from "react";
import { Wind } from "lucide-react";

interface Snowflake {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  alpha: number;
  kind: "dot" | "crystal" | "gold";
}

interface PuffParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
}

const NUM_BINS = 72;
const MAX_SNOW_FRAC = 0.1;
const CLEAR_THRESHOLD_FRAC = 0.05;
const DEPOSIT_KERNEL = [0.1, 0.22, 0.36, 0.22, 0.1];
const DEPOSIT_AMOUNT = 0.014;
const CLEAR_DURATION_MS = 450;

export function SnowfallCanvas() {
  const [active, setActive] = useState(false);
  const [canClear, setCanClear] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const clearBtnRef = useRef<HTMLButtonElement | null>(null);
  const clearActionRef = useRef<(() => void) | null>(null);
  const lastBtnBottomRef = useRef<number>(14);

  useEffect(() => {
    const checkSeason = () => {
      const isWinter = document.documentElement.dataset.season === "winter";
      setActive(isWinter);
      if (!isWinter) {
        setCanClear(false);
      }
    };
    checkSeason();

    const observer = new MutationObserver(checkSeason);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-season"],
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    let lastTime = performance.now();
    let canClearVisible = false;
    let clearing = false;
    let clearStartMs = 0;

    const driftBins = new Float32Array(NUM_BINS);
    const clearStartSnapshot = new Float32Array(NUM_BINS);
    const puffs: PuffParticle[] = [];

    if (reduceMotion) {
      for (let i = 0; i < NUM_BINS; i += 1) {
        const ridge = 0.056 + 0.005 * Math.sin(i * 0.24) + 0.003 * Math.cos(i * 0.55);
        driftBins[i] = Math.min(MAX_SNOW_FRAC, Math.max(0.05, ridge));
      }
      canClearVisible = true;
      setCanClear(true);
    }

    const flakes: Snowflake[] = Array.from({ length: 72 }, (_, idx) => ({
      x: ((idx * 97 + 13) % 1000) / 1000,
      y: ((idx * 173 + 29) % 1000) / 1000,
      radius: 1.25 + (idx % 4) * 0.75,
      speedY: 0.05 + (idx % 5) * 0.013,
      swayAmp: 8 + (idx % 4) * 5,
      swayFreq: 0.0005 + (idx % 3) * 0.0002,
      phase: idx * 0.7,
      alpha: 0.26 + (idx % 4) * 0.13,
      kind: idx % 5 === 0 ? "crystal" : idx % 7 === 0 ? "gold" : "dot",
    }));

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const getAverageFrac = (): number => {
      let sum = 0;
      for (let i = 0; i < NUM_BINS; i += 1) {
        sum += driftBins[i];
      }
      return sum / NUM_BINS;
    };

    const syncButtonState = (h: number) => {
      const avg = getAverageFrac();
      const shouldShow = !clearing && avg >= CLEAR_THRESHOLD_FRAC;
      if (shouldShow !== canClearVisible) {
        canClearVisible = shouldShow;
        setCanClear(shouldShow);
      }
      if (shouldShow) {
        const avgPx = avg * h;
        const targetBottom = Math.round(Math.max(10, Math.min(avgPx * 0.35, 34)));
        lastBtnBottomRef.current = targetBottom;
        if (clearBtnRef.current) {
          clearBtnRef.current.style.setProperty("--snow-btn-bottom", `${targetBottom}px`);
        }
      }
    };

    const smoothDrift = () => {
      // Gentle neighbor relaxation to form natural rolling hills
      for (let i = 1; i < NUM_BINS - 1; i += 1) {
        const avg = (driftBins[i - 1] + driftBins[i] * 6 + driftBins[i + 1]) / 8;
        driftBins[i] = Math.min(MAX_SNOW_FRAC, avg);
      }
      driftBins[0] = Math.min(MAX_SNOW_FRAC, (driftBins[0] * 3 + driftBins[1]) / 4);
      driftBins[NUM_BINS - 1] = Math.min(
        MAX_SNOW_FRAC,
        (driftBins[NUM_BINS - 1] * 3 + driftBins[NUM_BINS - 2]) / 4,
      );
    };

    const stepPhysics = (nowMs: number, dtSec: number, w: number, h: number) => {
      if (clearing) {
        const elapsed = nowMs - clearStartMs;
        const t = Math.min(1, elapsed / CLEAR_DURATION_MS);
        const remaining = Math.pow(1 - t, 2);
        for (let i = 0; i < NUM_BINS; i += 1) {
          driftBins[i] = clearStartSnapshot[i] * remaining;
        }
        for (let p = puffs.length - 1; p >= 0; p -= 1) {
          const puff = puffs[p];
          puff.x += puff.vx * dtSec;
          puff.y += puff.vy * dtSec;
          puff.alpha = Math.max(0, puff.alpha - dtSec * 1.9);
          if (puff.alpha <= 0) {
            puffs.splice(p, 1);
          }
        }
        if (t >= 1) {
          driftBins.fill(0);
          clearing = false;
        }
      }

      for (let idx = 0; idx < flakes.length; idx += 1) {
        const flake = flakes[idx];
        flake.y += flake.speedY * dtSec;
        const swayPx = Math.sin(nowMs * flake.swayFreq + flake.phase) * flake.swayAmp;
        const px = flake.x * w + swayPx;
        const py = flake.y * h;

        const binIdx = Math.max(
          0,
          Math.min(NUM_BINS - 1, Math.floor((Math.max(0, Math.min(w - 1, px)) / w) * NUM_BINS)),
        );
        const surfaceY = h * (1 - driftBins[binIdx]);

        if (py >= surfaceY) {
          if (!clearing) {
            for (let k = -2; k <= 2; k += 1) {
              const target = Math.max(0, Math.min(NUM_BINS - 1, binIdx + k));
              const nextVal = driftBins[target] + DEPOSIT_AMOUNT * DEPOSIT_KERNEL[k + 2];
              driftBins[target] = Math.min(MAX_SNOW_FRAC, nextVal);
            }
          }
          // Respawn cleanly above viewport with deterministic jitter
          flake.y = -0.02 - ((idx * 37 + nowMs * 0.013) % 70) / 1000;
          flake.x = ((flake.x * 1000 + 313 + (idx % 19) * 23) % 1000) / 1000;
        }
      }

      if (!clearing) {
        smoothDrift();
      }
      syncButtonState(h);
    };

    const drawDriftLayer = (
      w: number,
      h: number,
      heightOffsetScale: number,
      xShiftPx: number,
      fill: string | CanvasGradient,
      strokeColor?: string,
    ) => {
      const stepX = w / (NUM_BINS - 1);
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i < NUM_BINS; i += 1) {
        const frac = Math.min(MAX_SNOW_FRAC, driftBins[i] * heightOffsetScale);
        pts.push({
          x: i * stepX + xShiftPx,
          y: h - frac * h,
        });
      }

      ctx.beginPath();
      ctx.moveTo(-20, h + 4);
      ctx.lineTo(pts[0].x, pts[0].y);
      for (let i = 0; i < pts.length - 1; i += 1) {
        const midX = (pts[i].x + pts[i + 1].x) * 0.5;
        const midY = (pts[i].y + pts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(w + 20, last.y);
      ctx.lineTo(w + 20, h + 4);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();

      if (strokeColor) {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 0; i < pts.length - 1; i += 1) {
          const midX = (pts[i].x + pts[i + 1].x) * 0.5;
          const midY = (pts[i].y + pts[i + 1].y) * 0.5;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
        }
        ctx.lineTo(w + 20, last.y);
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }
    };

    const draw = (nowMs: number) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      // Draw falling snowflakes & gold stardust motes
      for (const flake of flakes) {
        const sway = reduceMotion
          ? 0
          : Math.sin(nowMs * flake.swayFreq + flake.phase) * flake.swayAmp;
        const px = flake.x * w + sway;
        const py = flake.y * h;

        if (flake.kind === "gold") {
          ctx.fillStyle = `rgba(245, 201, 107, ${(flake.alpha * 0.85).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(px, py, flake.radius * 0.85, 0, Math.PI * 2);
          ctx.fill();
        } else if (flake.kind === "crystal") {
          const arm = flake.radius * 2.1;
          ctx.strokeStyle = `rgba(246, 244, 236, ${flake.alpha.toFixed(2)})`;
          ctx.lineWidth = 0.9;
          for (let k = 0; k < 3; k += 1) {
            const angle = (k * Math.PI) / 3 + (reduceMotion ? 0 : nowMs * 0.00035 + flake.phase);
            const dx = Math.cos(angle) * arm;
            const dy = Math.sin(angle) * arm;
            ctx.beginPath();
            ctx.moveTo(px - dx, py - dy);
            ctx.lineTo(px + dx, py + dy);
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = `rgba(246, 244, 236, ${flake.alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(px, py, flake.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Draw accumulated bottom snowdrift (translucent, strictly capped at <= 10% screen height)
      const avgFrac = getAverageFrac();
      if (avgFrac > 0.0015) {
        // Subtle background ridge for layered winter depth
        drawDriftLayer(w, h, 1.0, -14, "rgba(196, 222, 238, 0.12)");

        // Translucent frosted snowbank so underlying cards & text stay legible
        const topY = h * (1 - MAX_SNOW_FRAC);
        const grad = ctx.createLinearGradient(0, topY, 0, h);
        grad.addColorStop(0, "rgba(244, 249, 255, 0.24)");
        grad.addColorStop(0.55, "rgba(220, 236, 248, 0.18)");
        grad.addColorStop(1, "rgba(192, 214, 232, 0.28)");
        drawDriftLayer(w, h, 0.94, 0, grad, "rgba(248, 252, 255, 0.48)");
      }

      // Draw gentle clearing sparkles when snow is cleared
      for (const puff of puffs) {
        ctx.fillStyle = `rgba(248, 251, 255, ${puff.alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(puff.x, puff.y, puff.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    clearActionRef.current = () => {
      if (reduceMotion) {
        driftBins.fill(0);
        canClearVisible = false;
        setCanClear(false);
        draw(performance.now());
        return;
      }
      if (clearing) return;
      clearing = true;
      clearStartMs = performance.now();
      clearStartSnapshot.set(driftBins);
      canClearVisible = false;
      setCanClear(false);

      const w = window.innerWidth;
      const h = window.innerHeight;
      for (let i = 0; i < 20; i += 1) {
        const px = ((i + 0.5) / 20) * w;
        const binIdx = Math.min(NUM_BINS - 1, Math.floor((px / w) * NUM_BINS));
        const surfaceY = h * (1 - driftBins[binIdx]);
        puffs.push({
          x: px,
          y: surfaceY,
          vx: ((i % 5) - 2) * 28,
          vy: -45 - (i % 4) * 22,
          radius: 1.8 + (i % 3) * 0.9,
          alpha: 0.85,
        });
      }
    };

    const tick = (now: number) => {
      const dtSec = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      if (document.visibilityState === "visible") {
        stepPhysics(now, dtSec, window.innerWidth, window.innerHeight);
        draw(now);
      }
      if (!reduceMotion) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    window.addEventListener("resize", resize);
    syncButtonState(window.innerHeight);
    draw(lastTime);
    if (!reduceMotion) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      clearActionRef.current = null;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [active]);

  useEffect(() => {
    if (canClear && clearBtnRef.current) {
      clearBtnRef.current.style.setProperty("--snow-btn-bottom", `${lastBtnBottomRef.current}px`);
    }
  }, [canClear]);

  if (!active) return null;

  return (
    <>
      <canvas ref={canvasRef} className="snowfall-canvas" aria-hidden="true" />
      {canClear && (
        <button
          ref={clearBtnRef}
          type="button"
          className="snow-clear-btn"
          aria-label="Clear accumulated snow"
          onClick={() => clearActionRef.current?.()}
        >
          <Wind size={13} aria-hidden="true" />
          <span>Clear snow</span>
        </button>
      )}
    </>
  );
}
