"use client";

import { cn } from "@/lib/utils";

type Props = {
  src: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  festive?: boolean;
};

/**
 * Brand logo wrapper with a small, cute Christmas Santa hat perched
 * playfully on the top-left orange arm of the "U" in the Upgrade Talents India logo.
 * Uses the logo's native 1760×894 viewBox so placement stays pixel-locked
 * across mobile, tablet, desktop, navbar, drawer, and footer.
 */
export default function BrandLogo({
  src,
  alt,
  className,
  imgClassName,
  festive = true,
}: Props) {
  return (
    <span className={cn("relative inline-flex shrink-0 items-center", className)}>
      <img
        src={src}
        alt={alt}
        className={cn("block w-auto object-contain", imgClassName)}
      />
      {festive && (
        <svg
          viewBox="0 0 1760 894"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 size-full overflow-visible"
        >
          <defs>
            <linearGradient id="uti-santa-red" x1="20%" y1="0%" x2="80%" y2="100%">
              <stop offset="0%" stopColor="#ef4444" />
              <stop offset="55%" stopColor="#dc2626" />
              <stop offset="100%" stopColor="#991b1b" />
            </linearGradient>
            <linearGradient id="uti-santa-fur" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#e5e7eb" />
            </linearGradient>
            <filter id="uti-santa-shadow" x="-40%" y="-40%" width="180%" height="180%">
              <feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#000000" floodOpacity="0.26" />
            </filter>
          </defs>

          {/* Verified pixel-locked tilt on top-left edge of the orange "U" arm (x=168..283, y=225) */}
          <g transform="translate(0 12) rotate(-22 224 224)" filter="url(#uti-santa-shadow)">
            {/* Clean non-self-intersecting classic Santa hat cone drooping gently left */}
            <path
              d="M 278 218 C 282 138, 254 70, 192 64 C 144 60, 104 100, 88 152 C 106 154, 122 140, 148 128 C 142 158, 142 188, 144 218 Z"
              fill="url(#uti-santa-red)"
            />
            {/* Soft curved fabric highlight */}
            <path
              d="M 250 184 C 246 130, 226 88, 190 80"
              fill="none"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="9"
              strokeLinecap="round"
            />
            {/* Fluffy white rounded fur brim */}
            <rect
              x="132"
              y="200"
              width="158"
              height="44"
              rx="22"
              fill="url(#uti-santa-fur)"
              stroke="#d1d5db"
              strokeWidth="4"
            />
            {/* Cute fluffy pom-pom resting lightly on the left tip */}
            <circle
              cx="86"
              cy="154"
              r="24"
              fill="url(#uti-santa-fur)"
              stroke="#d1d5db"
              strokeWidth="4"
            />
          </g>
        </svg>
      )}
    </span>
  );
}
