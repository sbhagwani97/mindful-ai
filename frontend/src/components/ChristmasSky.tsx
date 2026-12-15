"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";

const GARLAND_SWAGS = Array.from({ length: 12 }, (_, idx) => idx * 120);
const GARLAND_BULB_COLORS = ["#f5c96b", "#e03e4f", "#56c27a", "#fff4d9"];

export function ChristmasSky() {
  const [active, setActive] = useState(false);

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

  if (!active) return null;

  return (
    <div className="christmas-sky" aria-hidden="true">
      {/* Top scalloped evergreen garland with gentle fairy lights */}
      <svg
        className="christmas-garland"
        viewBox="0 0 1440 34"
        preserveAspectRatio="xMidYMin slice"
      >
        <path
          d={GARLAND_SWAGS.map((x) => `M${x},2 Q${x + 60},24 ${x + 120},2`).join(" ")}
          fill="none"
          stroke="rgba(54, 108, 74, 0.72)"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d={GARLAND_SWAGS.map((x) => `M${x},4 Q${x + 60},20 ${x + 120},4`).join(" ")}
          fill="none"
          stroke="rgba(245, 201, 107, 0.22)"
          strokeWidth="1"
        />
        {GARLAND_SWAGS.flatMap((x, swagIdx) =>
          [24, 60, 96].map((offset, bIdx) => {
            const bx = x + offset;
            const by = offset === 60 ? 13 : 9;
            const color = GARLAND_BULB_COLORS[(swagIdx * 3 + bIdx) % GARLAND_BULB_COLORS.length];
            const delay = `${((swagIdx + bIdx) % 5) * 1.1}s`;
            return (
              <g key={`${swagIdx}-${bIdx}`} className="christmas-bulb" style={{ animationDelay: delay }}>
                <circle cx={bx} cy={by} r="6" fill={color} opacity="0.18" />
                <circle cx={bx} cy={by} r="2.4" fill={color} />
              </g>
            );
          }),
        )}
      </svg>

      {/* Soft winter moon & 4-point stars */}
      <svg className="christmas-moon" viewBox="0 0 220 140" fill="none">
        <defs>
          <radialGradient id="christmas-moon-halo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(255, 244, 214, 0.35)" />
            <stop offset="60%" stopColor="rgba(245, 201, 107, 0.1)" />
            <stop offset="100%" stopColor="rgba(245, 201, 107, 0)" />
          </radialGradient>
        </defs>
        <circle cx="158" cy="54" r="46" fill="url(#christmas-moon-halo)" />
        <circle cx="158" cy="54" r="20" fill="#faf2dd" opacity="0.86" />
        <circle cx="166" cy="49" r="18" fill="var(--winter-paper)" opacity="0.28" />
        {/* 4-point Bethlehem / winter stars */}
        <path className="christmas-star" d="M62 34 L64 40 L70 42 L64 44 L62 50 L60 44 L54 42 L60 40 Z" fill="#f7d88b" />
        <path className="christmas-star christmas-star--delayed" d="M106 20 L107.5 24 L111.5 25.5 L107.5 27 L106 31 L104.5 27 L100.5 25.5 L104.5 24 Z" fill="#fff3d6" />
        <path className="christmas-star" d="M196 92 L197.5 96 L201.5 97.5 L197.5 99 L196 103 L194.5 99 L190.5 97.5 L194.5 96 Z" fill="#f7d88b" />
      </svg>

      {/* Realistic Santa & 4 Reindeers gliding across the night sky */}
      <div className="christmas-sleigh-track">
        <div className="christmas-sleigh">
          <Image
            src="/christmas/santa-sleigh.png"
            alt=""
            width={1344}
            height={756}
            className="christmas-sleigh__art"
            sizes="(max-width: 768px) 320px, 480px"
          />
        </div>
      </div>
    </div>
  );
}
