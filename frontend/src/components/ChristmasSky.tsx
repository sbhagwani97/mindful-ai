"use client";

import React, { useEffect, useState } from "react";

const GARLAND_SWAGS = Array.from({ length: 12 }, (_, idx) => idx * 120);
const GARLAND_BULB_COLORS = ["#f5c96b", "#e03e4f", "#56c27a", "#fff4d9"];

interface ReindeerProps {
  x: number;
  y: number;
  scale?: number;
  isRudolph?: boolean;
}

function ReindeerFigure({ x, y, scale = 1, isRudolph = false }: ReindeerProps) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Antlers */}
      <path
        d="M32 10 C31 5, 29 2, 26 0 M29 4 L32 1 M34 10 C36 5, 39 2, 41 0 M37 4 L34 1"
        fill="none"
        stroke="#ecd6b3"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {/* Back legs stretched out */}
      <path
        d="M11 26 L3 34 M14 27 L9 36"
        fill="none"
        stroke="#a97449"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Front leaping legs */}
      <path
        d="M28 24 L37 29 M31 23 L41 25"
        fill="none"
        stroke="#c68d5c"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {/* Torso & arched neck */}
      <path
        d="M9 22 C13 17, 23 17, 29 19 L33 11 C34 9, 38 9, 41 11 C43 12, 44 14, 42 15 C39 16, 36 16, 34 18 C34 22, 31 26, 26 27 C20 28, 13 27, 9 24 Z"
        fill="#c68d5c"
      />
      {/* Short fluffy tail */}
      <path d="M8 21 L4 18" stroke="#f6eedc" strokeWidth="2.2" strokeLinecap="round" />
      {/* Red harness collar + gold jingle bell */}
      <path d="M29 16 L34 20" stroke="#e03e4f" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="33" cy="21" r="1.6" fill="#f5c96b" />
      {/* Rudolph's glowing red nose */}
      {isRudolph ? (
        <g>
          <circle cx="43.5" cy="13.2" r="5.5" fill="rgba(255, 62, 78, 0.35)" />
          <circle cx="43.5" cy="13.2" r="2.1" fill="#ff3b4e" />
        </g>
      ) : (
        <circle cx="43" cy="13.2" r="1.2" fill="#3a2417" />
      )}
    </g>
  );
}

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

      {/* Santa & 3 Reindeers gliding across the night sky */}
      <div className="christmas-sleigh-track">
        <svg className="christmas-sleigh" viewBox="0 0 430 112" fill="none">
          {/* Stardust trail behind sleigh */}
          <circle cx="10" cy="84" r="1.4" fill="#f5c96b" opacity="0.45" />
          <circle cx="22" cy="79" r="1.8" fill="#fff4d9" opacity="0.6" />
          <circle cx="35" cy="86" r="1.3" fill="#f5c96b" opacity="0.55" />
          <path d="M44 74 L45.5 77.5 L49 79 L45.5 80.5 L44 84 L42.5 80.5 L39 79 L42.5 77.5 Z" fill="#f5c96b" opacity="0.7" />

          {/* Gift sack & wrapped presents inside sleigh */}
          <ellipse cx="69" cy="59" rx="11" ry="12" fill="#8b3b4b" />
          <rect x="64" y="45" width="11" height="10" rx="1.5" transform="rotate(-12 64 45)" fill="#3b8d5b" />
          <path d="M69 44 L71 54" stroke="#f5c96b" strokeWidth="1.4" />
          <rect x="75" y="49" width="9" height="9" rx="1.5" transform="rotate(8 75 49)" fill="#f5c96b" />

          {/* Santa Claus */}
          <g>
            {/* Torso & white coat trim */}
            <path d="M84 66 C82 54, 87 46, 97 46 C104 46, 108 53, 107 66 Z" fill="#d93243" />
            <path d="M83 65 L108 65" stroke="#faf6ed" strokeWidth="3.2" strokeLinecap="round" />
            {/* Black belt & gold buckle */}
            <path d="M86 58 L106 58" stroke="#22191c" strokeWidth="2.4" />
            <rect x="96" y="56.5" width="4" height="3.2" rx="0.5" fill="#f5c96b" />
            {/* Head, rosy face & white beard */}
            <circle cx="96" cy="40" r="6" fill="#f5c9b0" />
            <path d="M91 41 C91 48, 97 51, 102 46 C103 44, 101 41, 98 41 Z" fill="#faf6ed" />
            {/* Drooping red Santa hat + white pom-pom */}
            <path d="M90 37 C91 29, 98 28, 102 35 Z" fill="#d93243" />
            <path d="M90 36 C85 33, 81 36, 79 39" stroke="#d93243" strokeWidth="4.2" strokeLinecap="round" />
            <circle cx="78" cy="40" r="2.6" fill="#faf6ed" />
            <path d="M89 37 L103 36" stroke="#faf6ed" strokeWidth="2.8" strokeLinecap="round" />
            {/* Gloved arm holding reins */}
            <path d="M100 50 L111 49" stroke="#d93243" strokeWidth="4" strokeLinecap="round" />
            <circle cx="112" cy="49" r="2.2" fill="#22191c" />
          </g>

          {/* Crimson & Gold Sleigh */}
          <g>
            {/* Sleigh body */}
            <path
              d="M52 60 C53 76, 62 84, 84 84 L117 84 C126 84, 130 76, 126 67 C121 71, 114 71, 109 65 L82 65 C75 65, 68 58, 59 57 C54 57, 52 58, 52 60 Z"
              fill="#d93243"
            />
            <path
              d="M54 59 C66 59, 73 66, 82 66 L110 66 C115 71, 121 71, 126 67"
              stroke="#f5c96b"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            {/* Runners & struts */}
            <path d="M68 84 L66 92 M108 84 L109 92" stroke="#f5c96b" strokeWidth="2.2" strokeLinecap="round" />
            <path
              d="M52 92 L125 92 C134 92, 139 86, 135 80 C133 77, 128 79, 130 82"
              stroke="#f5c96b"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </g>

          {/* Curved golden reins connecting Santa to all 3 reindeers */}
          <path
            d="M112 49 Q148 56 198 52 Q236 50 272 44 Q312 40 356 31"
            stroke="#f5c96b"
            strokeWidth="1.1"
            strokeOpacity="0.82"
            strokeLinecap="round"
          />
          <path
            d="M112 49 Q152 62 204 56 Q242 54 278 48 Q318 44 364 33"
            stroke="#f5c96b"
            strokeWidth="0.9"
            strokeOpacity="0.58"
            strokeLinecap="round"
          />

          {/* 3 Reindeers in flight (staggered climb, Rudolph leading) */}
          <ReindeerFigure x={168} y={35} scale={0.96} />
          <ReindeerFigure x={244} y={26} scale={0.98} />
          <ReindeerFigure x={324} y={16} scale={1.04} isRudolph />
        </svg>
      </div>
    </div>
  );
}
