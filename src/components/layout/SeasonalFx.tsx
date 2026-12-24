"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Seasonal snowfall overlay matching Upgrade-Talents-India-Mobile's SeasonalFx:
 * - Active automatically every year from 22 Dec through 2 Jan.
 * - Re-checks the date when the tab becomes visible again (midnight rollover).
 * - Never intercepts clicks/touches (`pointer-events: none`).
 * - Stays off on `/judge` and when `prefers-reduced-motion: reduce` is enabled.
 * - Pure GPU-composited CSS transforms (`translate3d`) for silky 60fps+ with zero JS frame loop.
 * - Scales flake density cleanly for desktop (36) vs mobile (22) with identical physics & sizing.
 */

type Season = { snow: boolean };

type Flake = {
  left: number;
  size: number;
  opacity: number;
  fallMs: number;
  fallDelayMs: number;
  sway: number;
  swayHalfMs: number;
  swayDelayMs: number;
};

const FORCE_FX =
  process.env.NODE_ENV !== "production" &&
  process.env.NEXT_PUBLIC_FORCE_FX === "1";

function seasonFor(d: Date): Season {
  if (FORCE_FX) return { snow: true };
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return {
    snow: (m === 12 && day >= 22) || (m === 1 && day <= 2),
  };
}

function makeFlakes(count: number): Flake[] {
  return Array.from({ length: count }, () => {
    const size = 2.5 + Math.random() * 4; // 2.5px – 6.5px (exact match to mobile)
    const fallMs = 9000 + Math.random() * 7000 - size * 400; // bigger = closer = faster
    const offset = Math.random();
    const sway = 8 + Math.random() * 14; // 8px – 22px horizontal drift
    const swayPeriodMs = 2400 + Math.random() * 2000;
    const phase = Math.random();
    return {
      left: Math.random() * 100,
      size,
      opacity: 0.35 + (size / 6.5) * 0.5, // 0.54 – 0.85 (exact match to mobile)
      fallMs,
      fallDelayMs: -(offset * fallMs),
      sway,
      swayHalfMs: swayPeriodMs / 2,
      swayDelayMs: -(phase * swayPeriodMs),
    };
  });
}

export default function SeasonalFx() {
  const pathname = usePathname();
  const [season, setSeason] = useState<Season>({ snow: false });
  const [reduced, setReduced] = useState(false);
  const [flakes, setFlakes] = useState<Flake[]>([]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateReduced = () => setReduced(mq.matches);
    updateReduced();
    mq.addEventListener?.("change", updateReduced);

    const checkSeason = () => setSeason(seasonFor(new Date()));
    checkSeason();

    const onVisibility = () => {
      if (document.visibilityState === "visible") checkSeason();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const wide = window.innerWidth >= 768;
    setFlakes(makeFlakes(wide ? 36 : 22));

    return () => {
      mq.removeEventListener?.("change", updateReduced);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  if (
    reduced ||
    !season.snow ||
    flakes.length === 0 ||
    pathname?.startsWith("/judge")
  ) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="uti-snow-layer fixed inset-0 z-[50] overflow-hidden pointer-events-none select-none"
    >
      {flakes.map((f, i) => (
        <span
          key={i}
          className="uti-snow-fall"
          style={{
            left: `${f.left}%`,
            animationDuration: `${f.fallMs}ms`,
            animationDelay: `${f.fallDelayMs}ms`,
          }}
        >
          <span
            className="uti-snow-dot"
            style={{
              width: `${f.size}px`,
              height: `${f.size}px`,
              opacity: f.opacity,
              animationDuration: `${f.swayHalfMs}ms`,
              animationDelay: `${f.swayDelayMs}ms`,
              ["--snow-sway" as any]: `${f.sway}px`,
            }}
          />
        </span>
      ))}
    </div>
  );
}
