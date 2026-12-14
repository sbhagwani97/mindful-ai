"use client";

import React, { useMemo, useState } from "react";
import type { DailyActivityPoint } from "@/lib/types";

interface PracticeHeatmapProps {
  days: DailyActivityPoint[];
  compact?: boolean;
  embedded?: boolean;
  title?: string;
}

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function getHeatLevel(point: DailyActivityPoint): 0 | 1 | 2 | 3 | 4 {
  if (point.sessions <= 0) return 0;
  if (point.sessions >= 4 || point.minutes >= 35) return 4;
  if (point.sessions === 3 || point.minutes >= 20) return 3;
  if (point.sessions === 2 || point.minutes >= 10) return 2;
  return 1;
}

function formatReadableDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  return dt.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatDayTooltip(point: DailyActivityPoint): string {
  const dateLabel = formatReadableDate(point.date);
  if (point.sessions === 0) {
    return `No sessions on ${dateLabel}`;
  }
  const sessionWord = point.sessions === 1 ? "session" : "sessions";
  const minutePart = point.minutes > 0 ? `, ${point.minutes} min` : "";
  return `${point.sessions} ${sessionWord}${minutePart} on ${dateLabel}`;
}

export function PracticeHeatmap({
  days,
  compact = false,
  embedded = false,
  title = "Practice consistency",
}: PracticeHeatmapProps) {
  const [hoveredDay, setHoveredDay] = useState<DailyActivityPoint | null>(null);

  const { weeks, monthLabels, totalSessions, activeDays } = useMemo(() => {
    if (!days.length) {
      return {
        weeks: [] as DailyActivityPoint[][],
        monthLabels: [] as string[],
        totalSessions: 0,
        activeDays: 0,
      };
    }

    const grouped: DailyActivityPoint[][] = [];
    for (let i = 0; i < days.length; i += 7) {
      grouped.push(days.slice(i, i + 7));
    }

    const visibleWeeks = compact && grouped.length > 26 ? grouped.slice(-26) : grouped;
    const flatVisible = visibleWeeks.flat();

    let totalCount = 0;
    let activeCount = 0;
    for (const day of flatVisible) {
      totalCount += day.sessions;
      if (day.sessions > 0) activeCount += 1;
    }

    let lastMonth = -1;
    const labels = visibleWeeks.map((week, colIdx) => {
      const firstDay = week[0];
      if (!firstDay) return "";
      const monthIdx = Number(firstDay.date.slice(5, 7)) - 1;
      if (monthIdx !== lastMonth && (colIdx > 0 || visibleWeeks.length <= 28)) {
        lastMonth = monthIdx;
        return MONTH_NAMES[monthIdx] ?? "";
      }
      if (colIdx === 0) {
        lastMonth = monthIdx;
      }
      return "";
    });

    return {
      weeks: visibleWeeks,
      monthLabels: labels,
      totalSessions: totalCount,
      activeDays: activeCount,
    };
  }, [days, compact]);

  const defaultReadout = compact
    ? `${totalSessions} ${totalSessions === 1 ? "session" : "sessions"} in the last 26 weeks`
    : `${totalSessions} ${totalSessions === 1 ? "session" : "sessions"} across ${activeDays} active ${activeDays === 1 ? "day" : "days"}`;

  return (
    <section
      className={`heatmap-panel ${embedded ? "heatmap-panel--embedded" : ""}`}
      aria-label={title}
    >
      <div className="heatmap-head">
        <h2>{title}</h2>
        <span className="heatmap-readout" aria-live="polite">
          {hoveredDay ? formatDayTooltip(hoveredDay) : defaultReadout}
        </span>
      </div>

      {weeks.length === 0 ? (
        <p style={{ fontSize: "var(--text-sm)" }}>No calendar data available yet.</p>
      ) : (
        <div className="heatmap-scroller">
          <div className="heatmap-grid-wrap">
            <div className="heatmap-months" aria-hidden="true">
              {monthLabels.map((label, idx) => (
                <span key={idx} className="heatmap-month-cell">
                  {label}
                </span>
              ))}
            </div>

            <div className="heatmap-body">
              <div className="heatmap-days" aria-hidden="true">
                <span />
                <span>Mon</span>
                <span />
                <span>Wed</span>
                <span />
                <span>Fri</span>
                <span />
              </div>

              <div className="heatmap-weeks" aria-label="Daily practice activity">
                {weeks.map((week, colIdx) => (
                  <div key={week[0]?.date ?? colIdx} className="heatmap-week">
                    {week.map((day) => {
                      const level = getHeatLevel(day);
                      const label = formatDayTooltip(day);
                      return (
                        <button
                          key={day.date}
                          type="button"
                          className="heatmap-cell"
                          data-level={level}
                          aria-label={label}
                          title={label}
                          onMouseEnter={() => setHoveredDay(day)}
                          onMouseLeave={() => setHoveredDay(null)}
                          onFocus={() => setHoveredDay(day)}
                          onBlur={() => setHoveredDay(null)}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="heatmap-legend" aria-hidden="true">
        <span>Less</span>
        {[0, 1, 2, 3, 4].map((level) => (
          <span key={level} className="heatmap-legend__swatch" data-level={level} />
        ))}
        <span>More</span>
      </div>
    </section>
  );
}
