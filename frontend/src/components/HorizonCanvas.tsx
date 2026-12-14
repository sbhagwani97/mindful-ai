"use client";

import React, { useEffect, useRef } from "react";

interface DriftLine {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

interface HorizonLight {
  xFrac: number;
  size: number;
  phase: number;
}

export function HorizonCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    let visible = true;

    const lines: DriftLine[] = Array.from({ length: 34 }, (_, idx) => ({
      x: ((idx * 137) % 100) / 100,
      y: ((idx * 73) % 100) / 100,
      len: 28 + (idx % 5) * 14,
      speed: 0.00018 + (idx % 4) * 0.00007,
      alpha: 0.05 + (idx % 3) * 0.035,
    }));

    const lights: HorizonLight[] = Array.from({ length: 14 }, (_, idx) => ({
      xFrac: 0.28 + idx * 0.032,
      size: idx % 3 === 0 ? 2 : 1.3,
      phase: idx * 0.9,
    }));

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const drawFrame = (timeMs: number) => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (w <= 0 || h <= 0) return;

      ctx.clearRect(0, 0, w, h);

      // Subtle drifting atmospheric rain/wind streaks
      ctx.lineWidth = 1;
      for (const line of lines) {
        const yPos = ((line.y + (reduceMotion ? 0 : timeMs * line.speed)) % 1.15) * h - 40;
        const xPos = line.x * w;
        ctx.strokeStyle = `rgba(216, 224, 242, ${line.alpha})`;
        ctx.beginPath();
        ctx.moveTo(xPos, yPos);
        ctx.lineTo(xPos - line.len * 0.16, yPos + line.len);
        ctx.stroke();
      }

      // Low horizon silhouette & distant warm window lights
      const horizonY = h * 0.86;
      const glow = ctx.createRadialGradient(w * 0.5, horizonY, 10, w * 0.5, horizonY, w * 0.42);
      glow.addColorStop(0, "rgba(232, 184, 125, 0.14)");
      glow.addColorStop(1, "rgba(232, 184, 125, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, horizonY - 120, w, 160);

      ctx.strokeStyle = "rgba(232, 184, 125, 0.16)";
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(w, horizonY);
      ctx.stroke();

      for (const pt of lights) {
        const pulse = reduceMotion ? 0.7 : 0.45 + 0.45 * Math.sin(timeMs * 0.0011 + pt.phase);
        ctx.fillStyle = `rgba(240, 194, 132, ${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(pt.xFrac * w, horizonY - 2, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const tick = (now: number) => {
      if (visible) {
        drawFrame(now);
      }
      if (!reduceMotion && visible) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        visible = Boolean(entries[0]?.isIntersecting);
        if (visible && !reduceMotion) {
          window.cancelAnimationFrame(rafId);
          rafId = window.requestAnimationFrame(tick);
        }
      },
      { threshold: 0.05 },
    );
    observer.observe(canvas);

    window.addEventListener("resize", resize);
    drawFrame(0);
    if (!reduceMotion) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      observer.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className="horizon-canvas" aria-hidden="true" />;
}
