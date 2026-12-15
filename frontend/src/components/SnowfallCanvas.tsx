"use client";

import React, { useEffect, useRef, useState } from "react";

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

export function SnowfallCanvas() {
  const [active, setActive] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const checkSeason = () => {
      setActive(document.documentElement.dataset.season === "winter");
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

    const flakes: Snowflake[] = Array.from({ length: 64 }, (_, idx) => ({
      x: ((idx * 97) % 1000) / 1000,
      y: ((idx * 173) % 1000) / 1000,
      radius: 1.2 + (idx % 4) * 0.75,
      speedY: 0.000042 + (idx % 5) * 0.000018,
      swayAmp: 8 + (idx % 4) * 5,
      swayFreq: 0.00045 + (idx % 3) * 0.00018,
      phase: idx * 0.7,
      alpha: 0.24 + (idx % 4) * 0.12,
      kind: idx % 5 === 0 ? "crystal" : idx % 7 === 0 ? "gold" : "dot",
    }));

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const draw = (timeMs: number) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      for (const flake of flakes) {
        const py = reduceMotion
          ? flake.y * h
          : ((flake.y + timeMs * flake.speedY) % 1.04) * h - 10;
        const sway = reduceMotion
          ? 0
          : Math.sin(timeMs * flake.swayFreq + flake.phase) * flake.swayAmp;
        const px = flake.x * w + sway;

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
            const angle = (k * Math.PI) / 3 + (reduceMotion ? 0 : timeMs * 0.00035 + flake.phase);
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
    };

    const tick = (now: number) => {
      if (document.visibilityState === "visible") {
        draw(now);
      }
      if (!reduceMotion) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    window.addEventListener("resize", resize);
    draw(0);
    if (!reduceMotion) {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [active]);

  if (!active) return null;

  return <canvas ref={canvasRef} className="snowfall-canvas" aria-hidden="true" />;
}
