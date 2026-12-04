import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { SyntheticEvent } from "react";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(value?: number | null) {
  const n = Number(value ?? 0);
  if (!n) return "Free";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: n % 1 === 0 ? 0 : 2,
  }).format(n);
}

/**
 * Every date on this site is an Indian wall-clock date. The server renders in
 * UTC and the browser in the visitor's own zone, so anything derived from the
 * host timezone produces different HTML on each side and React throws the
 * server markup away (hydration error #418). Pinning the zone keeps both
 * renders identical. India has no DST, so the offset is a constant.
 */
export const IST_TZ = "Asia/Kolkata";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** The instant at which the given wall-clock time occurs in India. */
export function istTime(y: number, m: number, d: number, h = 0, mi = 0, s = 0, ms = 0) {
  return Date.UTC(y, m, d, h, mi, s, ms) - IST_OFFSET_MS;
}

/** Calendar parts of an instant as read off a clock in India. */
export function istParts(input: Date) {
  const u = new Date(input.getTime() + IST_OFFSET_MS);
  return {
    y: u.getUTCFullYear(),
    m: u.getUTCMonth(),
    d: u.getUTCDate(),
    h: u.getUTCHours(),
    mi: u.getUTCMinutes(),
  };
}

/**
 * A date-time string with no timezone designator, as the API sends them
 * ("2026-12-15T10:00:00"). The language parses these as the HOST's local time,
 * which is UTC on the server and the visitor's zone in the browser — the same
 * string then means two different instants and the two renders disagree.
 */
const NAIVE_DATE_TIME =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.(\d{1,3})\d*)?$/;
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parse an API date into the instant it actually names. A string that carries
 * an offset or a trailing Z already names an instant and is left to the normal
 * parser. A timezone-less DATE-TIME ("2026-12-06T04:30:00") is a UTC value the
 * backend stored and serialized without its "Z", so it is read as UTC — never
 * as host-local or IST, both of which land 5h30 off. A bare DATE-ONLY value has
 * no clock meaning, so it is pinned to the Indian calendar day it denotes.
 */
export function parseIst(input: string): Date {
  const trimmed = input.trim();

  const dateOnly = trimmed.match(DATE_ONLY);
  if (dateOnly) {
    const [, y, m, d] = dateOnly;
    return new Date(istTime(+y, +m - 1, +d));
  }

  const naive = trimmed.match(NAIVE_DATE_TIME);
  if (naive) {
    const [, y, m, d, h, mi, s, ms] = naive;
    return new Date(Date.UTC(+y, +m - 1, +d, +h, +mi, s ? +s : 0, ms ? +ms : 0));
  }

  return new Date(trimmed);
}

export function parseDate(input?: string | Date | null): Date | null {
  if (!input) return null;
  if (input instanceof Date) {
    return isNaN(input.getTime()) ? null : input;
  }
  const d = parseIst(input);
  return isNaN(d.getTime()) ? null : d;
}

export function formatEventDate(input?: string | Date | null) {
  const d = parseDate(input);
  if (!d) return typeof input === "string" ? input || "TBA" : "TBA";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: IST_TZ });
}

/**
 * Checks whether an event date (and optional time) has passed.
 * Returns true if the event has concluded.
 * If only a date is provided without a specific time, it expires after 23:59:59.999 of that day.
 * If a time is provided, it incorporates a buffer or end of day, whichever is later.
 */
export function isEventExpired(dateInput?: string | Date | null, timeInput?: string | null): boolean {
  if (!dateInput) return false;

  let eventYear: number;
  let eventMonth: number;
  let eventDay: number;
  let eventHours = 23;
  let eventMinutes = 59;
  let hasSpecificTime = false;

  if (dateInput instanceof Date) {
    if (isNaN(dateInput.getTime())) return false;
    const p = istParts(dateInput);
    eventYear = p.y;
    eventMonth = p.m;
    eventDay = p.d;
    eventHours = p.h;
    eventMinutes = p.mi;
    hasSpecificTime = eventHours !== 0 || eventMinutes !== 0;
  } else if (typeof dateInput === "string") {
    const trimmed = dateInput.trim();
    if (!trimmed) return false;

    // Matches YYYY-MM-DD
    const ymdMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (ymdMatch) {
      eventYear = parseInt(ymdMatch[1], 10);
      eventMonth = parseInt(ymdMatch[2], 10) - 1;
      eventDay = parseInt(ymdMatch[3], 10);
      // Check if there was also an inline time in the ISO string
      const isoTimeMatch = trimmed.match(/T(\d{1,2}):(\d{2})/);
      if (isoTimeMatch) {
        eventHours = parseInt(isoTimeMatch[1], 10);
        eventMinutes = parseInt(isoTimeMatch[2], 10);
        hasSpecificTime = true;
      }
    } else {
      const parsed = parseIst(trimmed);
      if (isNaN(parsed.getTime())) return false;
      const p = istParts(parsed);
      eventYear = p.y;
      eventMonth = p.m;
      eventDay = p.d;
      eventHours = p.h;
      eventMinutes = p.mi;
      hasSpecificTime = eventHours !== 0 || eventMinutes !== 0;
    }
  } else {
    return false;
  }

  // Parse timeInput if supplied separately (e.g. "10:00 PM", "6:30 PM", "18:00")
  if (timeInput && typeof timeInput === "string") {
    const timeMatch = timeInput.match(/(\d{1,2}):(\d{2})(?:\s*([aApP][mM]))?/);
    if (timeMatch) {
      let h = parseInt(timeMatch[1], 10);
      const m = parseInt(timeMatch[2], 10);
      const mer = timeMatch[3]?.toUpperCase();
      if (mer === "PM" && h < 12) h += 12;
      else if (mer === "AM" && h === 12) h = 0;
      eventHours = h;
      eventMinutes = m;
      hasSpecificTime = true;
    }
  }

  // End of that calendar day, in India
  const endOfDay = istTime(eventYear, eventMonth, eventDay, 23, 59, 59, 999);

  let expiryTime = endOfDay;
  if (hasSpecificTime) {
    const startDateTime = istTime(eventYear, eventMonth, eventDay, eventHours, eventMinutes, 0, 0);
    // 4 hours buffer after start time
    const bufferTime = startDateTime + (4 * 60 * 60 * 1000);
    expiryTime = Math.max(bufferTime, endOfDay);
  }

  return Date.now() > expiryTime;
}

export function isDeadlinePassed(deadlineInput?: string | Date | null): boolean {
  if (!deadlineInput) return false;
  if (deadlineInput instanceof Date) {
    return Date.now() > deadlineInput.getTime();
  }
  const trimmed = String(deadlineInput).trim();
  if (!trimmed) return false;
  const ymdMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (ymdMatch) {
    const y = parseInt(ymdMatch[1], 10);
    const m = parseInt(ymdMatch[2], 10) - 1;
    const d = parseInt(ymdMatch[3], 10);
    // Deadline closes at end of that day in India (23:59:59.999 IST)
    const endOfDay = istTime(y, m, d, 23, 59, 59, 999);
    return Date.now() > endOfDay;
  }
  const parsed = parseIst(trimmed).getTime();
  return !isNaN(parsed) && Date.now() > parsed;
}

export function splitDate(input?: string | null) {
  const d = parseDate(input);
  if (!d) return { day: "--", month: "TBA", weekday: "", year: "" };
  return {
    day: d.toLocaleDateString("en-IN", { day: "2-digit", timeZone: IST_TZ }),
    month: d.toLocaleDateString("en-IN", { month: "short", timeZone: IST_TZ }).toUpperCase(),
    weekday: d.toLocaleDateString("en-IN", { weekday: "short", timeZone: IST_TZ }),
    year: String(istParts(d).y),
  };
}

export function countdownParts(target?: string | null) {
  const d = parseDate(target);
  if (!d) return null;
  const diff = d.getTime() - Date.now();
  if (diff <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0, done: true };
  return {
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff / 3600000) % 24),
    minutes: Math.floor((diff / 60000) % 60),
    seconds: Math.floor((diff / 1000) % 60),
    done: false,
  };
}

/** Curated fallback imagery (royalty-free Unsplash) used only when CMS has no image. */
export const FALLBACK_IMAGES = [
  // Verified dance / stage imagery. Index 0 is the hero backdrop.
  "https://images.unsplash.com/photo-1547153760-18fc86324498?auto=format&fit=crop&w=1400&q=80",
  "https://images.unsplash.com/photo-1535525153412-5a42439a210d?auto=format&fit=crop&w=1400&q=80",
  "https://images.unsplash.com/photo-1518834107812-67b0b7c58434?auto=format&fit=crop&w=1400&q=80",
  "https://images.unsplash.com/photo-1545959570-a94084071b5d?auto=format&fit=crop&w=1400&q=80",
  "https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1400&q=80",
  "https://images.unsplash.com/photo-1540039155733-5bb30b53aa14?auto=format&fit=crop&w=1400&q=80",
];

/** Hosts/values that are placeholder data from the CMS and will never resolve to a real image. */
const BAD_IMAGE_PATTERNS = [/(^|\/\/)(www\.)?example\.(com|org|net)/i, /placeholder/i, /your-?domain/i];

export function isUsableImageUrl(url: string | undefined | null): url is string {
  if (!url || typeof url !== "string" || !url.trim()) return false;
  const trimmed = url.trim();
  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://") && !trimmed.startsWith("/") && !trimmed.startsWith("data:")) {
    return false;
  }
  return !BAD_IMAGE_PATTERNS.some((re) => re.test(trimmed));
}

function fallbackImage(seed: string | number) {
  const i = typeof seed === "number" ? seed : seed.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  return FALLBACK_IMAGES[Math.abs(i) % FALLBACK_IMAGES.length];
}

export function imageFor(url: string | undefined | null, seed: string | number = 0) {
  if (isUsableImageUrl(url)) return url;
  return fallbackImage(seed);
}

/**
 * onError handler for <img>: swaps a failed image to a deterministic fallback once.
 * Guards against infinite loops if the fallback itself fails.
 */
export function onImageError(seed: string | number = 0) {
  return (e: SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.dataset.fallbackApplied) return;
    img.dataset.fallbackApplied = "1";
    img.src = fallbackImage(seed);
  };
}

export function truncate(text = "", max = 140) {
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

/** Returns valid live/test Razorpay order ID, stripping any mock `order_rzp_*` fallback. */
export function getValidRazorpayOrderId(orderId: unknown): string | undefined {
  if (!orderId) return undefined;
  const s = String(orderId).trim();
  return s.startsWith("order_") && !s.startsWith("order_rzp_") ? s : undefined;
}

/** Normalizes an Indian mobile number to 10 digits for Razorpay Checkout prefill. */
export function formatRazorpayContact(phone: unknown): string | undefined {
  const digits = String(phone || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : undefined;
}

/**
 * Places UPI / QR Code first in Razorpay Standard Checkout while retaining
 * Card, NetBanking and Wallet. Omitting `flows` allows Razorpay to show
 * Dynamic QR on desktop screens and UPI App Intent on mobile viewports.
 */
export function getRazorpayDisplayConfig() {
  return {
    display: {
      blocks: {
        upi_qr: {
          name: "UPI / QR Code",
          instruments: [{ method: "upi" }],
        },
      },
      sequence: ["block.upi_qr", "card", "netbanking", "wallet"],
      preferences: {
        show_default_blocks: true,
      },
    },
  };
}
