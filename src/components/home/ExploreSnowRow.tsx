"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CardSnow, IconSnow, SnowChunks, useSnowPile, useSnowSeason } from "@/components/layout/SnowLedge";
import { ICON_TOPS } from "@/components/layout/snowContours";

/**
 * Mobile-matching Explore 3D cards row with interactive settling snow
 * (CardSnow + IconSnow + tumbling SnowChunks) that appears during the
 * winter season (22 Dec – 2 Jan). Brushing, hovering, or tapping any card
 * knocks the snow off, and it slowly builds back up again.
 */

const ICON = 68;
const LIFT = 28;

const ITEMS = [
  { key: "events", label: "Events", href: "/events", icon: "/icons/3d_events.png", glow: "#ff6a2b" },
  { key: "contests", label: "Contests", href: "/competitions", icon: "/icons/3d_contest.png", glow: "#ea580c" },
  { key: "academy", label: "Academy", href: "/courses", icon: "/icons/3d_academy.png", glow: "#f59e0b" },
  { key: "shop", label: "Shop", href: "/shop", icon: "/icons/3d_shop.png", glow: "#ff6a2b" },
] as const;

export default function ExploreSnowRow() {
  const snowOn = useSnowSeason();
  if (!snowOn) return null;

  return (
    <section
      aria-label="Explore categories"
      className="mx-auto w-full max-w-[1440px] px-4 pt-6 pb-8 sm:px-6 lg:px-8"
    >
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-lg font-bold tracking-tight text-[var(--fg)] sm:text-xl">
          Explore
        </h2>
        <span className="text-[11px] font-medium text-[var(--fg-subtle)]">
          Hover or tap icons to brush off snow ❄️
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 pt-[28px] sm:grid-cols-4 sm:gap-4">
        {ITEMS.map((item, idx) => (
          <ExploreSnowCell key={item.key} item={item} index={idx} />
        ))}
      </div>
    </section>
  );
}

function ExploreSnowCell({
  item,
  index,
}: {
  item: (typeof ITEMS)[number];
  index: number;
}) {
  const pile = useSnowPile(index * 1200, 0.25);
  const cardRef = useRef<HTMLAnchorElement>(null);
  const [w, setW] = useState(0);

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const measure = () => setW(Math.round(el.getBoundingClientRect().width));
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const origins = w
    ? [
        { x: w / 2, y: 0, spread: Math.max(40, w - 28), count: 9 },
        { x: w / 2, y: -LIFT + ICON * 0.16, spread: ICON * 0.65, count: 5 },
      ]
    : [];

  return (
    <Link
      ref={cardRef}
      href={item.href}
      onMouseEnter={pile.knock}
      onTouchStart={pile.knock}
      onClick={pile.knock}
      className="group relative flex h-[92px] flex-col items-center justify-end rounded-[20px] border border-[var(--border)] bg-[var(--surface)] pb-3.5 transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.97]"
      style={{
        boxShadow: `0 12px 28px -18px ${item.glow}66`,
      }}
    >
      {/* Subtle brand gradient wash inside card */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-[20px]"
        style={{
          background: `linear-gradient(180deg, ${item.glow}26 0%, ${item.glow}0a 55%, transparent 100%)`,
        }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 top-0 h-px bg-white/20"
      />

      {/* Settling snow hugging the card's rounded top edge (behind the 3D icon) */}
      {w > 0 && <CardSnow pile={pile} width={w} radius={20} maxPile={9} dripCount={3} />}

      {/* 3D icon standing out above the card edge, with snow along its real top contour */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 -translate-x-1/2 transition-transform duration-300 group-hover:scale-105"
        style={{ top: -LIFT, width: ICON, height: ICON }}
      >
        <img
          src={item.icon}
          alt=""
          width={ICON}
          height={ICON}
          className="size-full object-contain drop-shadow-[0_10px_14px_rgba(234,88,12,0.28)]"
        />
        <IconSnow pile={pile} tops={ICON_TOPS[item.key]} size={ICON} />
      </span>

      <span className="relative z-10 text-[13.5px] font-bold tracking-tight text-[var(--fg)]">
        {item.label}
      </span>

      {/* Tumbling snow chunks on brush/hover/tap */}
      {w > 0 && <SnowChunks pile={pile} origins={origins} />}
    </Link>
  );
}
