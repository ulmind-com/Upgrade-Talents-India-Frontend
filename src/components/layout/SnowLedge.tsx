"use client";

import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";

/**
 * Web port of Upgrade-Talents-India-Mobile's SnowLedge.tsx:
 * Realistic SVG snow that slowly settles & piles up on rounded cards, the
 * floating navbar/logo pill, and 3D icon contours during the winter season
 * (22 Dec – 2 Jan). Hovering, clicking, or brushing knocks the snow off into
 * tumbling chunks, then it slowly gathers back again.
 */

const BUILD_MS = 65000; // empty -> full thickness
const FIRST_SETTLE = 2200; // brief fall before snow starts sticking
const REBUILD_AFTER = 4500; // pause after brushing before rebuilding
const STEP_MS = 900; // ~1 rebuild/sec (lightweight, zero 60fps SVG churn)
const STEP = STEP_MS / BUILD_MS;

const FORCE_FX =
  process.env.NODE_ENV !== "production" &&
  process.env.NEXT_PUBLIC_FORCE_FX === "1";

export function isSnowSeason(d: Date = new Date()): boolean {
  if (FORCE_FX) return true;
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return (m === 12 && day >= 22) || (m === 1 && day <= 2);
}

export function useSnowSeason(): boolean {
  const [on, setOn] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setOn(!mq.matches && isSnowSeason());
    update();

    const onVis = () => {
      if (document.visibilityState === "visible") update();
    };
    mq.addEventListener?.("change", update);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      mq.removeEventListener?.("change", update);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return on;
}

export type SnowPile = {
  on: boolean;
  fill: number;
  dropSeq: number;
  dropAmt: number;
  knock: () => void;
};

export function useSnowPile(startDelay = 0, initialFill = 0): SnowPile {
  const on = useSnowSeason();
  const [fill, setFill] = useState(0);
  const [dropSeq, setDropSeq] = useState(0);
  const [dropAmt, setDropAmt] = useState(0);
  const fillRef = useRef(0);
  const lastKnockRef = useRef(0);
  const resumeAtRef = useRef(0);

  useEffect(() => {
    if (!on) {
      fillRef.current = 0;
      setFill(0);
      return;
    }
    const startVal = Math.max(0, Math.min(1, initialFill));
    fillRef.current = startVal;
    setFill(startVal);
    resumeAtRef.current = Date.now() + (startVal > 0 ? 0 : FIRST_SETTLE + startDelay);

    const id = window.setInterval(() => {
      if (Date.now() < resumeAtRef.current) return;
      if (fillRef.current >= 1) return;
      const next = Math.min(1, fillRef.current + STEP);
      fillRef.current = next;
      setFill(next);
    }, STEP_MS);

    return () => window.clearInterval(id);
  }, [on, startDelay, initialFill]);

  const knock = useCallback(() => {
    const now = Date.now();
    if (!on || now - lastKnockRef.current < 450 || fillRef.current < 0.12) return;
    lastKnockRef.current = now;
    setDropAmt(fillRef.current);
    setDropSeq((s) => s + 1);
    resumeAtRef.current = now + REBUILD_AFTER;
    fillRef.current = 0;
    setFill(0);
  }, [on]);

  return { on, fill, dropSeq, dropAmt, knock };
}

/* ── Path helpers (exact Mobile geometry math) ── */

function shape(ux: number[], uy: number[], lx: number[], ly: number[]): string {
  const n = ux.length;
  if (n < 2) return "";
  let d = `M${ux[0].toFixed(2)} ${uy[0].toFixed(2)}`;
  for (let i = 1; i < n - 1; i++) {
    d += `Q${ux[i].toFixed(2)} ${uy[i].toFixed(2)} ${((ux[i] + ux[i + 1]) / 2).toFixed(2)} ${((uy[i] + uy[i + 1]) / 2).toFixed(2)}`;
  }
  d += `L${ux[n - 1].toFixed(2)} ${uy[n - 1].toFixed(2)}L${lx[n - 1].toFixed(2)} ${ly[n - 1].toFixed(2)}`;
  for (let i = n - 2; i > 0; i--) {
    d += `Q${lx[i].toFixed(2)} ${ly[i].toFixed(2)} ${((lx[i] + lx[i - 1]) / 2).toFixed(2)} ${((ly[i] + ly[i - 1]) / 2).toFixed(2)}`;
  }
  return d + `L${lx[0].toFixed(2)} ${ly[0].toFixed(2)}Z`;
}

function line(x: number[], y: number[]): string {
  const n = x.length;
  if (n < 2) return "";
  let d = `M${x[0].toFixed(2)} ${y[0].toFixed(2)}`;
  for (let i = 1; i < n - 1; i++) {
    d += `Q${x[i].toFixed(2)} ${y[i].toFixed(2)} ${((x[i] + x[i + 1]) / 2).toFixed(2)} ${((y[i] + y[i + 1]) / 2).toFixed(2)}`;
  }
  return d + `L${x[n - 1].toFixed(2)} ${y[n - 1].toFixed(2)}`;
}

const gauss = (x: number, c: number, w: number) => Math.exp(-((x - c) * (x - c)) / (2 * w * w));

function SnowGradient({ id }: { id: string }) {
  return (
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FFFFFF" />
        <stop offset="0.55" stopColor="#F4F8FE" />
        <stop offset="1" stopColor="#CBDAEE" />
      </linearGradient>
    </defs>
  );
}

const useSvgId = (p: string) => p + useId().replace(/[^a-zA-Z0-9]/g, "");

/* ── Snow hugging a rounded card / navbar pill's top edge ── */

type CardGeo = { x: number[]; y: number[]; nx: number[]; ny: number[]; t: number[]; drip: number[] };

function cardGeometry(w: number, r: number, maxPile: number, head: number, dripCount: number): CardGeo {
  const safeR = Math.min(r, Math.max(4, w / 2 - 2));
  const g: CardGeo = { x: [], y: [], nx: [], ny: [], t: [], drip: [] };
  const push = (x: number, y: number, nx: number, ny: number) => {
    g.x.push(x);
    g.y.push(y);
    g.nx.push(nx);
    g.ny.push(ny);
  };
  const arc = (cx: number, from: number, to: number, steps: number) => {
    for (let i = 0; i <= steps; i++) {
      const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
      push(cx + safeR * Math.cos(a), head + safeR + safeR * Math.sin(a), Math.cos(a), Math.sin(a));
    }
  };

  arc(safeR, 198, 268, 9);
  const span = Math.max(10, w - 2 * safeR);
  const stepPx = span > 500 ? 18 : 6;
  const flat = Math.max(6, Math.round(span / stepPx));
  for (let i = 1; i < flat; i++) {
    push(safeR + (span * i) / flat, head, 0, -1);
  }
  arc(w - safeR, 272, 342, 9);

  const ph1 = Math.random() * 6;
  const ph2 = Math.random() * 6;
  const lumpCount = span > 500 ? 5 : 2;
  const lumps = Array.from({ length: lumpCount }, (_, i) => ({
    c: safeR + ((i + 0.5) / lumpCount) * span + (Math.random() - 0.5) * (span / (lumpCount * 3)),
    a: 1.4 + Math.random() * 2.2,
    w: span > 500 ? 14 + Math.random() * 14 : 6,
  }));
  const drips = Array.from({ length: dripCount }, () => ({
    c: safeR + Math.random() * span,
    a: 2 + Math.random() * 3.2,
    s: 1.6 + Math.random() * 1.6,
  }));

  for (let i = 0; i < g.x.length; i++) {
    const up = Math.max(0, -g.ny[i]);
    const wave =
      0.5 +
      0.5 * (Math.sin(g.x[i] * 0.14 + ph1) * 0.55 + Math.sin(g.x[i] * 0.045 + ph2) * 0.45);
    const lump = lumps.reduce((s, l) => s + l.a * gauss(g.x[i], l.c, l.w), 0);
    g.t.push((maxPile * (0.65 + 0.35 * wave) + lump) * Math.pow(up, 2.2));
    g.drip.push(g.ny[i] === -1 ? drips.reduce((s, d) => s + d.a * gauss(g.x[i], d.c, d.s), 0) : 0);
  }
  return g;
}

export function CardSnow({
  pile,
  width,
  radius = 20,
  maxPile = 9,
  dripCount = 3,
}: {
  pile: SnowPile;
  width: number;
  radius?: number;
  maxPile?: number;
  dripCount?: number;
}) {
  const gid = useSvgId("cs");
  const head = maxPile + 6;
  const [geo, setGeo] = useState<{ w: number; g: CardGeo } | null>(null);

  useEffect(() => {
    if (!pile.on || width < 24 || geo?.w === width) return;
    const id = window.setTimeout(
      () => setGeo({ w: width, g: cardGeometry(width, radius, maxPile, head, dripCount) }),
      0
    );
    return () => window.clearTimeout(id);
  }, [pile.on, width, radius, maxPile, head, dripCount, geo?.w]);

  const paths = useMemo(() => {
    if (!geo) return { body: "", rim: "", contact: "" };
    const g = geo.g;
    const f = pile.fill;
    const ux: number[] = [];
    const uy: number[] = [];
    const lx: number[] = [];
    const ly: number[] = [];
    const rx: number[] = [];
    const ry: number[] = [];
    const cx: number[] = [];
    const cy: number[] = [];

    for (let i = 0; i < g.x.length; i++) {
      const t = g.t[i] * f;
      ux.push(g.x[i] + g.nx[i] * t);
      uy.push(g.y[i] + g.ny[i] * t);
      const tuck = Math.min(1.5, t) + g.drip[i] * f;
      lx.push(g.x[i] - g.nx[i] * tuck);
      ly.push(g.y[i] - g.ny[i] * tuck);
      rx.push(g.x[i] + g.nx[i] * t);
      ry.push(g.y[i] + g.ny[i] * t + 0.6);
      cx.push(g.x[i] - g.nx[i] * (tuck + 0.9));
      cy.push(g.y[i] - g.ny[i] * (tuck + 0.9));
    }
    return { body: shape(ux, uy, lx, ly), rim: line(rx, ry), contact: line(cx, cy) };
  }, [geo, pile.fill]);

  if (!pile.on || !geo || pile.fill <= 0.01) return null;
  const f = pile.fill;
  const svgH = head + Math.min(radius, 34) + 10;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute left-0 right-0"
      style={{
        top: -head,
        height: svgH,
        opacity: Math.min(1, f * 3.2),
        transition: f === 0 ? "opacity 140ms ease-out" : "opacity 350ms ease",
      }}
    >
      <svg width={width} height={svgH} viewBox={`0 0 ${width} ${svgH}`} className="block overflow-visible">
        <SnowGradient id={gid} />
        <path
          d={paths.contact}
          fill="none"
          stroke="#5B7FB8"
          strokeWidth={1.6}
          strokeOpacity={Math.min(0.42, f)}
          strokeLinecap="round"
        />
        <path d={paths.body} fill={`url(#${gid})`} />
        <path
          d={paths.rim}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={1.1}
          strokeOpacity={Math.min(0.95, f * 2)}
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

/* ── Snow resting along a 3D icon's real top contour ── */

const ICON_PILE = 6;
type IconGeo = { x: number[]; y: number[]; t: number[] }[];

function iconGeometry(tops: (number | null)[], size: number): IconGeo {
  const n = tops.length;
  const dx = size / (n - 1);
  const y = tops.map((v, i) => {
    if (v == null) return null;
    const near = [tops[i - 1], v, tops[i + 1]]
      .filter((k): k is number => k != null)
      .sort((a, b) => a - b);
    return near[Math.floor(near.length / 2)] * size;
  });
  const runs: IconGeo = [];
  let cur: { x: number[]; y: number[]; t: number[] } | null = null;
  for (let i = 0; i < n; i++) {
    const yi = y[i];
    const a = y[i - 1] ?? yi;
    const b = y[i + 1] ?? yi;
    if (yi == null || a == null || b == null) {
      if (cur && cur.x.length > 2) runs.push(cur);
      cur = null;
      continue;
    }
    const a2 = y[i - 2] ?? a;
    const b2 = y[i + 2] ?? b;
    const slope = Math.max(
      Math.abs(b - a) / (2 * dx),
      (Math.abs(yi - a2) + Math.abs(b2 - yi)) / (4 * dx)
    );
    const flat = Math.pow(Math.max(0, 1 - slope / 0.7), 1.4);
    if (!cur) cur = { x: [], y: [], t: [] };
    cur.x.push(i * dx);
    cur.y.push(yi);
    cur.t.push(ICON_PILE * flat * (0.75 + Math.random() * 0.25));
  }
  if (cur && cur.x.length > 2) runs.push(cur);
  runs.forEach((r) => {
    const m = r.t.length;
    r.t = r.t.map((t, i) => t * Math.min(1, (i + 0.5) / 2.5, (m - i - 0.5) / 2.5));
  });
  return runs;
}

export function IconSnow({
  pile,
  tops,
  size,
}: {
  pile: SnowPile;
  tops?: (number | null)[];
  size: number;
}) {
  const gid = useSvgId("is");
  const [geo, setGeo] = useState<IconGeo | null>(null);

  useEffect(() => {
    if (!pile.on || !tops || geo) return;
    const id = window.setTimeout(() => setGeo(iconGeometry(tops, size)), 0);
    return () => window.clearTimeout(id);
  }, [pile.on, tops, size, geo]);

  const d = useMemo(() => {
    if (!geo) return "";
    const f = pile.fill;
    let out = "";
    for (let k = 0; k < geo.length; k++) {
      const r = geo[k];
      const ux: number[] = [];
      const uy: number[] = [];
      const lx: number[] = [];
      const ly: number[] = [];
      for (let i = 0; i < r.x.length; i++) {
        const t = r.t[i] * f;
        ux.push(r.x[i]);
        uy.push(r.y[i] - t);
        lx.push(r.x[i]);
        ly.push(r.y[i] + Math.min(1.3, t));
      }
      out += shape(ux, uy, lx, ly);
    }
    return out;
  }, [geo, pile.fill]);

  if (!pile.on || !geo || pile.fill <= 0.01) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0"
      style={{ opacity: Math.min(1, pile.fill * 3.2) }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block overflow-visible">
        <SnowGradient id={gid} />
        <path d={d} fill={`url(#${gid})`} />
      </svg>
    </div>
  );
}

/* ── Tumbling snow chunks when knocked/brushed off ── */

type Chunk = {
  x: number;
  y: number;
  size: number;
  drift: number;
  fall: number;
  ms: number;
  spin: number;
};

export function SnowChunks({
  pile,
  origins,
}: {
  pile: SnowPile;
  origins: { x: number; y: number; spread: number; count: number }[];
}) {
  const [chunks, setChunks] = useState<Chunk[]>([]);

  useEffect(() => {
    if (!pile.on || pile.dropSeq === 0 || origins.length === 0) return;
    const made: Chunk[] = origins.flatMap((o) =>
      Array.from({ length: o.count }, () => ({
        x: o.x + (Math.random() - 0.5) * o.spread,
        y: o.y,
        size: 2.8 + Math.random() * 4.5,
        drift: (Math.random() - 0.5) * 40,
        fall: 55 + Math.random() * 85,
        ms: 600 + Math.random() * 480,
        spin: (Math.random() - 0.5) * 260,
      }))
    );
    setChunks(made);
    const t = window.setTimeout(() => setChunks([]), 1200);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pile.dropSeq]);

  if (!pile.on || chunks.length === 0) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none select-none absolute inset-0 overflow-visible">
      {chunks.map((c, i) => (
        <span
          key={`${pile.dropSeq}-${i}`}
          className="uti-snow-chunk"
          style={{
            left: c.x - c.size / 2,
            top: c.y - c.size / 2,
            width: c.size,
            height: c.size * 0.85,
            animationDuration: `${c.ms}ms`,
            ["--chunk-drift" as any]: `${c.drift}px`,
            ["--chunk-fall" as any]: `${c.fall}px`,
            ["--chunk-spin" as any]: `${c.spin}deg`,
            ["--chunk-scale" as any]: 0.6 + pile.dropAmt * 0.6,
          }}
        />
      ))}
    </div>
  );
}
