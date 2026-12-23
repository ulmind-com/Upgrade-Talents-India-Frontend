"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Armchair,
  Crown,
  Sparkles,
  ShieldCheck,
  Zap,
  MapPin,
  Check,
  Info,
  AlertCircle,
  CheckCircle2,
  LogIn,
  Loader2,
  Banknote,
  CreditCard,
  X,
  ChevronRight,
  Ticket,
  Calendar,
  Clock,
  Users,
  ArrowLeft,
} from "lucide-react";
import { Reveal } from "@/components/motion/Reveal";
import { cn, formatEventDate, formatINR, isEventExpired, isDeadlinePassed, FALLBACK_IMAGES, getValidRazorpayOrderId, formatRazorpayContact, getRazorpayDisplayConfig } from "@/lib/utils";
import { activitiesApi, bookingsApi, paymentsApi, sanitizePublicEnv, type EventItem, type TicketTier, ApiError } from "@/lib/api";
import { useAuth, useTheme, scrollPageTo } from "@/components/motion/Providers";
import FormattedDescription from "@/components/ui/FormattedDescription";
import { EventCard } from "@/components/home/Sections";
import { useRealtimeSubscription } from "@/lib/realtime";

declare global {
  interface Window {
    Razorpay?: any;
  }
}

const MAX_QTY = 10;

const RULES: { q: string; a: string }[] = [
  {
    q: "Pass validity period",
    a: "Every pass is valid only for the event date and gate printed on the ticket. Passes cannot be carried forward to another show, and expired passes are rejected automatically at the gate.",
  },
  {
    q: "Registration for the event",
    a: "Your booking is confirmed the moment payment is verified on our server. A QR pass is issued instantly to your dashboard with your seating tier and assigned seats — no printout needed.",
  },
  {
    q: "Cancellation and rescheduling",
    a: "If you are unable to attend an event you have signed up for, please cancel at least 24 hours before the start time. If you cancel later than that, or fail to attend without notice, the booking is forfeited.",
  },
  {
    q: "Freezing a season ticket",
    a: "Multi-event passes can be frozen once per season for up to 30 days. Write to support with your booking reference before the freeze window starts.",
  },
  {
    q: "Refunds",
    a: "Approved refunds return to the original payment method within 5–7 business days. Gateway and convenience fees are non-refundable.",
  },
  {
    q: "Transfer of the ticket / pass",
    a: "Holder names are locked once passes are issued. Contact support with your booking reference to request a name change before the event date.",
  },
  {
    q: "Schedule changes",
    a: "If an event is rescheduled, your pass stays valid for the new date automatically. If it is cancelled outright, you are refunded in full.",
  },
];

/* ─────────────── SEATING ZONE METADATA HELPER ─────────────── */
export type SeatingZoneMeta = {
  rank: number; // 1 = Platinum/VIP, 2 = Gold, 3 = Silver, 4 = Bronze/Balcony/General
  badge: string;
  badgeLabel: string;
  zoneTitle: string;
  zoneSubtitle: string;
  themeColor: string;
  lightTextColor: string;
  badgeBg: string;
  borderClass: string;
  glowClass: string;
  bgGrad: string;
  badgeIcon: string;
  rowCodes: string[];
  seatsPerRow: number;
  leftCount: number;
  centerCount: number;
  rightCount: number;
  perks: string[];
};

export function getSeatingZoneMeta(name: string, price?: number): SeatingZoneMeta {
  const n = (name || "").toLowerCase();
  const isFree = (price !== undefined && Number(price) === 0) || n.includes("free");

  if (n.includes("plat") || n.includes("vip") || n.includes("royal") || n.includes("front") || n.includes("diamond")) {
    return {
      rank: 1,
      badge: "💎 PLATINUM / VIP",
      badgeLabel: "Top Tier · Front Stage",
      zoneTitle: "Platinum VIP Lounge",
      zoneSubtitle: "Front Row Prime Sightline · VIP Hospitality",
      themeColor: "#c084fc",
      lightTextColor: "#7e22ce",
      badgeBg: "rgba(192, 132, 252, 0.16)",
      borderClass: "border-purple-400/60 shadow-[0_0_25px_rgba(192,132,252,0.22)]",
      glowClass: "from-purple-500/20 via-pink-500/10 to-transparent",
      bgGrad: "linear-gradient(135deg, rgba(168,85,247,0.14), rgba(236,72,153,0.06))",
      badgeIcon: "💎",
      rowCodes: ["A", "B", "C", "D"],
      seatsPerRow: 14,
      leftCount: 2,
      centerCount: 10,
      rightCount: 2,
      perks: [
        "Front-Row Prime Stage Sightline",
        "Fast-Track VIP Gate Entry",
        "Complimentary Lounge Refreshment",
        "Artist & Judge Stage Proximity",
      ],
    };
  }
  if (n.includes("gold") || n.includes("exec") || n.includes("middle") || n.includes("premier")) {
    return {
      rank: 2,
      badge: "👑 GOLD / EXECUTIVE",
      badgeLabel: "Middle Tier · Center Arena",
      zoneTitle: "Gold Executive Field",
      zoneSubtitle: "Center Stage Elevated Perspective · Direct Eye Level",
      themeColor: "#fbbf24",
      lightTextColor: "#b45309",
      badgeBg: "rgba(245, 158, 11, 0.16)",
      borderClass: "border-amber-400/60 shadow-[0_0_25px_rgba(251,191,36,0.22)]",
      glowClass: "from-amber-500/20 via-yellow-500/10 to-transparent",
      bgGrad: "linear-gradient(135deg, rgba(245,158,11,0.14), rgba(217,119,6,0.06))",
      badgeIcon: "👑",
      rowCodes: ["E", "F", "G", "H"],
      seatsPerRow: 16,
      leftCount: 3,
      centerCount: 10,
      rightCount: 3,
      perks: [
        "Direct Center-Stage Eye Level",
        "Optimal Audio & Visual Sweet Spot",
        "Comfortable Arena Seating Spacing",
        "Express Check-In Desk",
      ],
    };
  }
  if (n.includes("silver") || n.includes("standard") || n.includes("mezz")) {
    return {
      rank: 3,
      badge: "⭐ SILVER / STANDARD",
      badgeLabel: "Standard Tier · Mezzanine",
      zoneTitle: "Silver Elevated Tier",
      zoneSubtitle: "Full Arena Panorama · Excellent Value",
      themeColor: "#94a3b8",
      lightTextColor: "#334155",
      badgeBg: "rgba(148, 163, 184, 0.18)",
      borderClass: "border-slate-400/60 shadow-[0_0_25px_rgba(148,163,184,0.22)]",
      glowClass: "from-slate-500/20 via-blue-500/10 to-transparent",
      bgGrad: "linear-gradient(135deg, rgba(100,116,139,0.14), rgba(71,85,105,0.06))",
      badgeIcon: "⭐",
      rowCodes: ["L", "M"],
      seatsPerRow: 18,
      leftCount: 4,
      centerCount: 10,
      rightCount: 4,
      perks: [
        "Elevated Panoramic Stage View",
        "High Quality Stadium Sound",
        "Dedicated Tier Restrooms",
        "Digital Matchday Programme",
      ],
    };
  }
  if (isFree) {
    return {
      rank: 5,
      badge: "🎁 FREE ENTRY PASS",
      badgeLabel: "Complimentary Pass · Open Admission",
      zoneTitle: "General Free Admission",
      zoneSubtitle: "Full Arena Access · 100% Free Official Entry",
      themeColor: "#34d399",
      lightTextColor: "#047857",
      badgeBg: "rgba(16, 185, 129, 0.16)",
      borderClass: "border-emerald-400/60 shadow-[0_0_25px_rgba(52,211,153,0.22)]",
      glowClass: "from-emerald-500/20 via-teal-500/10 to-transparent",
      bgGrad: "linear-gradient(135deg, rgba(16,185,129,0.14), rgba(5,150,105,0.06))",
      badgeIcon: "🎁",
      rowCodes: ["V", "W", "X", "Y"],
      seatsPerRow: 14,
      leftCount: 2,
      centerCount: 10,
      rightCount: 2,
      perks: [
        "100% Free Official Entry Pass",
        "Digital QR Check-in at Gate",
        "Full Show & Stage View Access",
        "Instant Admission Pass",
      ],
    };
  }
  // Default: Bronze / Balcony / General
  return {
    rank: 4,
    badge: n.includes("bronze") ? "🥉 BRONZE / GENERAL" : "🎫 GENERAL ADMISSION",
    badgeLabel: "Standard Admission · Arena",
    zoneTitle: n.includes("bronze") ? "Bronze Arena" : "General Field",
    zoneSubtitle: "High Energy Arena Atmosphere · Unbeatable Value",
    themeColor: "#38bdf8",
    lightTextColor: "#0369a1",
    badgeBg: "rgba(14, 165, 233, 0.16)",
    borderClass: "border-sky-400/60 shadow-[0_0_25px_rgba(56,189,248,0.22)]",
    glowClass: "from-sky-500/20 via-cyan-500/10 to-transparent",
    bgGrad: "linear-gradient(135deg, rgba(14,165,233,0.14), rgba(2,132,199,0.06))",
    badgeIcon: "🎫",
    rowCodes: ["L", "M"],
    seatsPerRow: 18,
    leftCount: 4,
    centerCount: 10,
    rightCount: 4,
    perks: [
      "Panoramic Full Arena View",
      "Electrifying Crowd Energy & Atmosphere",
      "Budget-Friendly Official Admission",
      "Access to Concessions & Merch",
    ],
  };
}

/* ─────────────── DYNAMIC CAPACITY SEAT GENERATOR ─────────────── */
const MASTER_ROW_LETTERS = [
  "A", "B", "C", "D", "E", "F", "G", "H", "J", "K", "L", "M", 
  "N", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z",
  "AA", "BB", "CC", "DD", "EE", "FF", "GG", "HH", "JJ", "KK",
  "LL", "MM", "NN", "PP", "QQ", "RR", "SS", "TT", "UU", "VV"
];

export interface TierGeneratedRow {
  rowCode: string;
  leftSeats: number[];
  centerSeats: number[];
  rightSeats: number[];
}

export function generateDynamicTierRows(
  tier: TicketTier,
  tierIdx: number,
  allTiers: TicketTier[]
): TierGeneratedRow[] {
  const cap = Math.max(1, Number(tier.total_quantity || tier.available || 50));

  // Determine standard layout proportions
  let seatsPerRow = 14;
  let standardLeft = 2;
  let standardCenter = 10;
  let standardRight = 2;

  if (cap <= 24) {
    seatsPerRow = 10;
    standardLeft = 2;
    standardCenter = 6;
    standardRight = 2;
  } else if (cap <= 70) {
    // 50 capacity: 4 rows (14, 14, 14, 8 = 50 seats)
    seatsPerRow = 14;
    standardLeft = 2;
    standardCenter = 10;
    standardRight = 2;
  } else if (cap <= 140) {
    seatsPerRow = 16;
    standardLeft = 3;
    standardCenter = 10;
    standardRight = 3;
  } else {
    // Large capacity (e.g. 300 seats): 15 rows of 20 seats
    seatsPerRow = 20;
    standardLeft = 4;
    standardCenter = 12;
    standardRight = 4;
  }

  // Calculate unique starting row index across previous tiers
  let startRowIdx = 0;
  for (let i = 0; i < tierIdx; i++) {
    const prevCap = Math.max(1, Number(allTiers[i]?.total_quantity || allTiers[i]?.available || 50));
    let prevSeatsPerRow = 14;
    if (prevCap <= 24) prevSeatsPerRow = 10;
    else if (prevCap <= 70) prevSeatsPerRow = 14;
    else if (prevCap <= 140) prevSeatsPerRow = 16;
    else prevSeatsPerRow = 20;
    startRowIdx += Math.ceil(prevCap / prevSeatsPerRow);
  }

  const rowCount = Math.ceil(cap / seatsPerRow);
  const rows: TierGeneratedRow[] = [];

  let seatsAssigned = 0;
  for (let r = 0; r < rowCount; r++) {
    const rowCode = MASTER_ROW_LETTERS[(startRowIdx + r) % MASTER_ROW_LETTERS.length];
    const seatsInThisRow = Math.min(seatsPerRow, cap - seatsAssigned);
    seatsAssigned += seatsInThisRow;

    let leftCount = standardLeft;
    let rightCount = standardRight;
    let centerCount = standardCenter;

    if (seatsInThisRow < seatsPerRow) {
      if (seatsInThisRow <= 4) {
        leftCount = 1;
        rightCount = 1;
        centerCount = Math.max(0, seatsInThisRow - 2);
      } else {
        leftCount = Math.min(standardLeft, Math.max(1, Math.floor(seatsInThisRow / 5)));
        rightCount = leftCount;
        centerCount = seatsInThisRow - (leftCount + rightCount);
      }
    }

    const leftSeats = Array.from({ length: leftCount }, (_, i) => i + 1);
    const centerSeats = Array.from({ length: centerCount }, (_, i) => i + 1 + leftCount);
    const rightSeats = Array.from({ length: rightCount }, (_, i) => i + 1 + leftCount + centerCount);

    rows.push({
      rowCode,
      leftSeats,
      centerSeats,
      rightSeats,
    });
  }

  return rows;
}

function loadRazorpay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") return resolve(false);
    if (window.Razorpay) return resolve(true);
    const existing = document.getElementById("razorpay-checkout-js");
    if (existing) {
      existing.addEventListener("load", () => resolve(true), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.id = "razorpay-checkout-js";
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function playSuccessChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.setValueAtTime(880.0, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.4);
  } catch {
    // Audio blocked or not supported
  }
}

export interface SelectedSeatInfo {
  seatId: string; // e.g. "A-01"
  rowCode: string; // e.g. "A"
  seatNum: number; // e.g. 1
  tierId: string;
  tierName: string;
  price: number;
}

export default function BookingFlow({
  event: initialEvent,
  related = [],
}: {
  event: EventItem;
  related?: EventItem[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedTierParam = searchParams.get("tier");
  const { user, loading: authLoading } = useAuth();
  const { theme } = useTheme();
  const isLight = theme === "blue" || theme === "light";

  const [event, setEvent] = useState<EventItem>(initialEvent);
  const heroRef = useRef<HTMLDivElement | null>(null);
  const prevStepRef = useRef<number>(1);

  // Initialize tiers immediately from initialEvent.categories so that all tiers (including Free) are present on first render
  const [tiers, setTiers] = useState<TicketTier[]>(() => {
    const configured = Array.isArray(initialEvent.categories) && initialEvent.categories.length > 0 ? initialEvent.categories : [];
    if (configured.length > 0) {
      return configured.map((cat, idx) => ({
        _id: `cat-tier-${idx}-${(cat.name || "").toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
        event_id: initialEvent._id,
        type: cat.name,
        category: cat.name,
        price: Number(cat.price ?? 0),
        total_quantity: Number(cat.capacity || initialEvent.capacity || 50),
        available: Number(cat.capacity || initialEvent.capacity || 50),
        description: cat.description || "",
        display_order: idx,
        is_visible: true,
      }));
    }
    return [];
  });
  const [loadingTiers, setLoadingTiers] = useState(tiers.length === 0);
  const [tiersError, setTiersError] = useState<string | null>(null);

  // Wizard Step: 1 = Seat Selection, 2 = Guest Names & Payment, 3 = Confirmation
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Active highlighted tier (when user clicks tier header)
  const [selectedTierId, setSelectedTierId] = useState<string | null>(() => tiers[0]?._id || null);

  // Booked seats from live backend
  const [bookedSeats, setBookedSeats] = useState<string[]>([]);
  const [loadingBookedSeats, setLoadingBookedSeats] = useState(true);

  // BookMyShow 5-Minute Seat Hold & Reservation State
  const [holdToken] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const stored = sessionStorage.getItem(`uti_hold_token_${initialEvent._id}`);
      if (stored) return stored;
      const gen = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `ht-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      try {
        sessionStorage.setItem(`uti_hold_token_${initialEvent._id}`, gen);
      } catch {}
      return gen;
    }
    return `ht-${Date.now()}`;
  });
  const [holdExpiresAt, setHoldExpiresAt] = useState<number | null>(null);
  const [holdSecondsLeft, setHoldSecondsLeft] = useState<number | null>(null);

  // Interactive Selected Seats array (BookMyShow style)
  const [selectedSeats, setSelectedSeats] = useState<SelectedSeatInfo[]>([]);
  const [attendeeNames, setAttendeeNames] = useState<string[]>([]);
  const attendeeInputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<"ONLINE" | "CASH">("ONLINE");
  const cashOnVenueAllowed = event.cash_on_venue_enabled !== false;

  useEffect(() => {
    if (!cashOnVenueAllowed && paymentMethod === "CASH") {
      setPaymentMethod("ONLINE");
    }
  }, [cashOnVenueAllowed, paymentMethod]);

  const [submitting, setSubmitting] = useState(false);
  // True during the short post-payment verification window (Razorpay captured →
  // backend verify). Drives the full-screen "Please wait" loader and stops the
  // checkout's ondismiss from flipping the button back to "Pay Now".
  const [finalizing, setFinalizing] = useState(false);
  const paymentCapturedRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<any | null>(null);

  // Pre-calculate deterministic, dynamic seating rows for each tier matching its exact capacity
  const tierSeatRowsMap = useMemo(() => {
    const map = new Map<string, TierGeneratedRow[]>();
    tiers.forEach((t, idx) => {
      map.set(t._id, generateDynamicTierRows(t, idx, tiers));
    });
    return map;
  }, [tiers]);

  // Client-side fresh re-fetch on mount ensures latest categories/prices without stale cache
  useEffect(() => {
    let active = true;
    activitiesApi
      .eventById(initialEvent._id)
      .then((fresh) => {
        if (active && fresh) setEvent(fresh);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialEvent._id]);

  // Load live booked seats (excluding seats held by caller's holdToken so caller can manage them)
  const fetchBookedSeats = useCallback(async () => {
    try {
      setLoadingBookedSeats(true);
      const res = await activitiesApi.eventBookedSeats(initialEvent._id, holdToken);
      if (res && Array.isArray(res.booked_seats)) {
        setBookedSeats(res.booked_seats.map((s) => String(s).toUpperCase()));
      }
    } catch {
      // Fallback empty booked seats
    } finally {
      setLoadingBookedSeats(false);
    }
  }, [initialEvent._id, holdToken]);

  useEffect(() => {
    fetchBookedSeats();
  }, [fetchBookedSeats]);

  // Real-time synchronization: automatically updates booked arena seats when other attendees book or get admitted
  useRealtimeSubscription(
    initialEvent._id ? [`event:${initialEvent._id}`, "admin:events", "global"] : ["global"],
    () => {
      fetchBookedSeats();
    },
    7000
  );

  // Synchronize seat holds with backend for BookMyShow temporary 5-minute reservation
  const syncHoldWithBackend = useCallback(
    async (seatsList: SelectedSeatInfo[]) => {
      if (!holdToken) return;
      const seatIds = seatsList.map((s) => s.seatId);
      if (seatIds.length === 0) {
        setHoldExpiresAt(null);
        setHoldSecondsLeft(null);
        setError(null);
        try {
          await activitiesApi.releaseSeats(initialEvent._id, { hold_token: holdToken });
        } catch {}
        fetchBookedSeats();
        return;
      }

      try {
        const res = await activitiesApi.holdSeats(initialEvent._id, {
          seats: seatIds,
          hold_token: holdToken,
          user_email: user?.email,
        });
        setError(null);
        if (res && res.expires_in) {
          const expTime = Date.now() + res.expires_in * 1000;
          setHoldExpiresAt(expTime);
          setHoldSecondsLeft(res.expires_in);
        }
      } catch (err: any) {
        const msg = err?.message || "Seat is already reserved by another attendee. Please choose another seat.";
        setError(msg);
        fetchBookedSeats();
      }
    },
    [holdToken, initialEvent._id, user?.email, fetchBookedSeats]
  );

  // BookMyShow 5-Minute Timer Countdown & Auto-Release on Expiry
  useEffect(() => {
    if (!holdExpiresAt || selectedSeats.length === 0) {
      setHoldSecondsLeft(null);
      return;
    }

    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.round((holdExpiresAt - Date.now()) / 1000));
      setHoldSecondsLeft(remaining);
      if (remaining <= 0) {
        clearInterval(timer);
        setSelectedSeats([]);
        setHoldExpiresAt(null);
        setHoldSecondsLeft(null);
        setError("Your 5-minute seat reservation has expired. Please select your seats again.");
        if (holdToken) {
          activitiesApi.releaseSeats(initialEvent._id, { hold_token: holdToken }).catch(() => {});
        }
        fetchBookedSeats();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [holdExpiresAt, selectedSeats.length, holdToken, initialEvent._id, fetchBookedSeats]);

  // Clean up held seats when user leaves booking page before completing
  useEffect(() => {
    return () => {
      if (holdToken && !confirmedBooking && selectedSeats.length > 0) {
        activitiesApi.releaseSeats(initialEvent._id, { hold_token: holdToken }).catch(() => {});
      }
    };
  }, [holdToken, initialEvent._id, confirmedBooking, selectedSeats.length]);

  const bookedSeatSet = useMemo(() => new Set(bookedSeats), [bookedSeats]);
  const selectedSeatMap = useMemo(() => new Map(selectedSeats.map((s) => [s.seatId, s])), [selectedSeats]);

  // Fetch ticket tiers and align strictly with event.categories as the primary authority
  useEffect(() => {
    let cancelled = false;

    const fetchTiers = () => {
      activitiesApi
        .tickets(event._id, { limit: 100 })
        .then((res) => {
          if (cancelled) return;
          const list = Array.isArray(res) ? res : [];
          const configuredCats = Array.isArray(event.categories) && event.categories.length > 0 ? event.categories : [];
          let visible: TicketTier[] = [];

          if (configuredCats.length > 0) {
            visible = configuredCats.map((cat, idx) => {
              const catNameClean = (cat.name || "").trim().toLowerCase();
              const matched = list.find((t) => {
                const tName = (t.category || t.type || "").trim().toLowerCase();
                return tName === catNameClean;
              }) || list[idx];

              const catCap = Number(cat.capacity != null ? cat.capacity : (event.capacity || 50));
              const catPrice = Number(cat.price != null ? cat.price : 0);
              const sold = matched ? Math.max(0, Number(matched.total_quantity || catCap) - Number(matched.available || catCap)) : 0;
              const avail = Math.max(0, catCap - sold);

              return {
                _id: matched?._id || `cat-tier-${idx}-${(cat.name || "").toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
                event_id: event._id,
                type: cat.name,
                category: cat.name,
                price: catPrice,
                total_quantity: catCap,
                available: avail,
                description: cat.description || matched?.description || "",
                display_order: idx,
                is_visible: true,
              };
            });
          } else if (list.length > 0) {
            visible = list.filter((t) => t.is_visible !== false);
            visible.sort((a, b) => {
              const metaA = getSeatingZoneMeta(a.category || a.type, a.price);
              const metaB = getSeatingZoneMeta(b.category || b.type, b.price);
              return metaA.rank - metaB.rank || b.price - a.price;
            });
          } else {
            visible = [{
              _id: `default-${event._id}`,
              event_id: event._id,
              type: event.category || "General Admission",
              category: event.category || "General Admission",
              price: Number(event.price || 0),
              total_quantity: Number(event.capacity || 100),
              available: Math.max(0, Number(event.capacity || 100) - Number(event.registered_count || 0)),
              description: "Standard Entry Admission",
              display_order: 0,
              is_visible: true,
            }];
          }

          setTiers(visible);

          if (preselectedTierParam) {
            const match = visible.find(
              (t) => (t.category || t.type).toLowerCase() === preselectedTierParam.toLowerCase()
            );
            if (match && (match.available ?? 0) > 0) {
              setSelectedTierId(match._id);
              return;
            }
          }

          setSelectedTierId((prev) => {
            if (prev && visible.some((t) => t._id === prev)) return prev;
            const firstOpen = visible.find((t) => (t.available ?? 0) > 0);
            return firstOpen?._id || visible[0]?._id || null;
          });
        })
        .catch((e) => {
          if (!cancelled) setTiersError(e?.message || "Could not load ticket types.");
        })
        .finally(() => {
          if (!cancelled) setLoadingTiers(false);
        });
    };

    fetchTiers();
    return () => {
      cancelled = true;
    };
  }, [event._id, event.ticket_enabled, event.categories, preselectedTierParam, event.capacity, event.price, event.registered_count, event.category]);

  // Synchronize attendee names array length with selectedSeats.length
  useEffect(() => {
    setAttendeeNames((prev) => {
      const needed = selectedSeats.length;
      const next = [...prev];
      while (next.length < needed) {
        const idx = next.length;
        next.push(idx === 0 ? user?.name || "" : "");
      }
      return next.slice(0, needed);
    });
  }, [selectedSeats.length, user?.name]);

  // Total price calculation
  const totalAmount = useMemo(() => {
    return selectedSeats.reduce((sum, s) => sum + s.price, 0);
  }, [selectedSeats]);

  // Backdrop Banner and Floating Poster Card from Admin Panel
  const backdropUrl = event.banner_url || event.banner_image_url || event.image_url || FALLBACK_IMAGES[0];
  const posterUrl = event.card_image_url || event.image_url || FALLBACK_IMAGES[1];

  // Date Parsing for the Date Badge (Day + Month + Year)
  const { eventDay, eventMonth, eventYear } = useMemo(() => {
    try {
      const d = new Date(event.date);
      if (isNaN(d.getTime())) return { eventDay: "14", eventMonth: "DEC", eventYear: "2026" };
      return {
        eventDay: String(d.getDate()).padStart(2, "0"),
        eventMonth: d.toLocaleString("en-US", { month: "short" }).toUpperCase(),
        eventYear: String(d.getFullYear()),
      };
    } catch {
      return { eventDay: "14", eventMonth: "DEC", eventYear: "2026" };
    }
  }, [event.date]);

  // Handle seat click (Toggle selection) with BookMyShow 5-minute atomic reservation
  const handleToggleSeat = (seatId: string, rowCode: string, seatNum: number, tierItem: TicketTier) => {
    setError(null);
    if (bookedSeatSet.has(seatId)) return;

    const exists = selectedSeats.some((s) => s.seatId === seatId);
    let nextList: SelectedSeatInfo[];
    if (exists) {
      nextList = selectedSeats.filter((s) => s.seatId !== seatId);
    } else {
      if (selectedSeats.length >= MAX_QTY) {
        setError(`Maximum ${MAX_QTY} seats can be selected per booking.`);
        return;
      }
      setSelectedTierId(tierItem._id);
      nextList = [
        ...selectedSeats,
        {
          seatId,
          rowCode,
          seatNum,
          tierId: tierItem._id,
          tierName: tierItem.category || tierItem.type,
          price: Number(tierItem.price || 0),
        },
      ];
    }
    setSelectedSeats(nextList);
    syncHoldWithBackend(nextList);
  };

  const removeSeat = (seatId: string) => {
    const nextList = selectedSeats.filter((s) => s.seatId !== seatId);
    setSelectedSeats(nextList);
    syncHoldWithBackend(nextList);
  };

  const clearAllSeats = () => {
    setSelectedSeats([]);
    setError(null);
    syncHoldWithBackend([]);
  };

  /* ── Booking Submission ── */
  const handleExecuteBooking = async () => {
    setError(null);
    paymentCapturedRef.current = false;

    if (!user) {
      router.push(`/login?next=/events/${event._id}/book`);
      return;
    }

    if (selectedSeats.length === 0) {
      setError("Please click and select at least one available seat on the arena map.");
      return;
    }

    // Every seat must carry a real attendee name so the single booking QR
    // validates all members by name at the gate (no blank / "Guest" entries).
    const missingIdx = selectedSeats.findIndex((_, i) => !(attendeeNames[i] || "").trim());
    if (missingIdx !== -1) {
      setStep(2);
      setError(`Enter the full name for every attendee — seat ${selectedSeats[missingIdx].seatId} is missing a name.`);
      requestAnimationFrame(() => {
        attendeeInputRefs.current[missingIdx]?.focus();
      });
      return;
    }

    const isExpired = isEventExpired(event.date, event.time);
    const isDeadlineOver = isDeadlinePassed(event.registration_deadline);
    if (isExpired) {
      setError(`This event concluded on ${formatEventDate(event.date)}. Ticket booking is closed.`);
      return;
    }
    if (isDeadlineOver) {
      setError(`The registration deadline (${formatEventDate(event.registration_deadline)}) has passed. Ticket booking is closed.`);
      return;
    }
    if (event.registration_enabled === false || event.ticket_enabled === false) {
      setError("Ticketing is currently closed for this event.");
      return;
    }

    setSubmitting(true);
    try {
      const holderNames = selectedSeats.map((_, i) => (attendeeNames[i] || "").trim() || user?.name || `Guest ${i + 1}`);
      const primaryCategory = selectedSeats[0]?.tierName || event.categories?.[0]?.name || "General";
      const seatIds = selectedSeats.map((s) => s.seatId);
      const chosenPaymentMode = totalAmount > 0 && cashOnVenueAllowed ? paymentMethod : "ONLINE";

      const booking = await bookingsApi.create({
        event_id: event._id,
        category: primaryCategory,
        quantity: selectedSeats.length,
        holder_names: holderNames,
        seats: seatIds,
        payment_method: chosenPaymentMode,
      });

      if (!booking?.payment_info || booking?.booking_status === "CONFIRMED" || chosenPaymentMode === "CASH") {
        playSuccessChime();
        setConfirmedBooking(booking);
        setStep(3);
        if (typeof window !== "undefined") {
          window.scrollTo({ top: 120, behavior: "smooth" });
        }
        fetchBookedSeats();

        // Auto-redirect to Dashboard tickets tab so the booking page closes cleanly
        const confirmedRef = booking?.booking_reference || booking?.booking_id || "CONFIRMED";
        setTimeout(() => {
          router.push(`/dashboard?tab=tickets&booking_ref=${encodeURIComponent(confirmedRef)}`);
        }, 2200);
        return;
      }

      // Online Razorpay Payment
      const info = booking.payment_info;
      if (!info || info.status === "PENDING_CONFIGURATION" || info.status === "ORDER_CREATION_FAILED") {
        throw new ApiError(
          info?.error || "Online payment gateway could not create a payment order right now. Please try again or choose Cash Spot Pass.",
          0
        );
      }

      const ok = await loadRazorpay();
      if (!ok) throw new ApiError("Could not reach payment gateway. Check your connection and retry.", 0);

      const keyId = info.key_id || info.checkout_data?.key || sanitizePublicEnv(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);
      if (!keyId) throw new ApiError("Payment gateway is not configured yet. Please contact support.", 0);

      const rawOrderId = info.order_id || info.checkout_data?.order_id;
      const validOrderId = getValidRazorpayOrderId(rawOrderId);
      if (!validOrderId) {
        throw new ApiError(
          "Could not initialize a valid Razorpay payment order. Please try again or use Cash Spot Pass.",
          0
        );
      }

      const normalizedContact = formatRazorpayContact(user?.phone_number);
      const targetBookingId = String(
        booking?.booking_id ||
        booking?._id ||
        booking?.id ||
        booking?.booking_reference ||
        booking?.payment_info?.notes?.booking_id ||
        ""
      );

      let releaseHandled = false;
      const releaseAbandonedCheckout = async (reasonMessage: string) => {
        if (paymentCapturedRef.current || releaseHandled) return;
        releaseHandled = true;
        try {
          if (targetBookingId) {
            const rel = await bookingsApi.cancelPending(targetBookingId);
            if (rel?.confirmed) {
              paymentCapturedRef.current = true;
              const confirmedRef = rel?.booking_reference || booking?.booking_reference || targetBookingId || "CONFIRMED";
              setConfirmedBooking({
                ...(booking || {}),
                booking_reference: confirmedRef,
                payment_status: "PAID",
                booking_status: "CONFIRMED",
                seats: booking?.seats || selectedSeats.map((s) => s.seatId),
                holder_names: booking?.holder_names || attendeeNames,
              });
              setStep(3);
              setError(null);
              fetchBookedSeats();
              return;
            }
          }
        } catch (err) {
          console.warn("Pending checkout release warning:", err);
        } finally {
          fetchBookedSeats();
          if (!paymentCapturedRef.current && selectedSeats.length > 0) {
            syncHoldWithBackend(selectedSeats);
          }
          setSubmitting(false);
        }
        setError(reasonMessage);
      };

      const rzp = new window.Razorpay({
        key: keyId,
        amount: info.amount_paise ?? Math.round(totalAmount * 100),
        currency: info.currency || "INR",
        name: info.checkout_data?.name || "Upgrade Talents India",
        description: info.checkout_data?.description || `Seats ${seatIds.join(", ")} — ${event.title}`,
        order_id: validOrderId,
        prefill: {
          email: user?.email || info.checkout_data?.prefill?.email || "",
          name: user?.name || "",
          ...(normalizedContact ? { contact: normalizedContact } : {}),
        },
        config: getRazorpayDisplayConfig(),
        theme: { color: "#e50914" },
        modal: {
          ondismiss: () => {
            // Razorpay fires ondismiss when the sheet closes. Delay check to let handler run if payment was captured.
            setTimeout(() => {
              if (paymentCapturedRef.current) return;
              void releaseAbandonedCheckout(
                "Payment cancelled — no amount was charged and no booking was confirmed. Try again or choose Cash Spot Pass."
              );
            }, 350);
          },
        },
        handler: async (resp: any) => {
          // Payment captured — hold the full-screen "Please wait" loader through verify.
          paymentCapturedRef.current = true;
          setFinalizing(true);
          // Immediately switch step to 3 and seed confirmed booking so Step 2 is never shown again
          setStep(3);

          const initialConfirmedObj = {
            ...(booking || {}),
            booking_reference: booking?.booking_reference || targetBookingId || "CONFIRMED",
            payment_status: "PAID",
            booking_status: "CONFIRMED",
            seats: booking?.seats || selectedSeats.map((s) => s.seatId),
            holder_names: booking?.holder_names || attendeeNames,
          };
          setConfirmedBooking(initialConfirmedObj);

          try {
            const verifyRes = await paymentsApi.verifyRazorpay({
              booking_id: targetBookingId,
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            });
            playSuccessChime();
            const confirmedRef = verifyRes?.booking_reference || booking?.booking_reference || targetBookingId || "CONFIRMED";
            const confirmedObj = {
              ...(booking || {}),
              booking_reference: confirmedRef,
              payment_status: "PAID",
              booking_status: "CONFIRMED",
              seats: booking?.seats || selectedSeats.map((s) => s.seatId),
              holder_names: booking?.holder_names || attendeeNames,
            };
            setConfirmedBooking(confirmedObj);
            setError(null);
            fetchBookedSeats();

            // Auto-redirect to Dashboard tickets tab so the booking page closes cleanly
            setTimeout(() => {
              router.push(`/dashboard?tab=tickets&booking_ref=${encodeURIComponent(confirmedRef)}`);
            }, 1800);
          } catch (e: any) {
            console.warn("Payment verification fallback:", e);
            // Payment was already captured by Razorpay. Never drop the user back to the checkout form.
            playSuccessChime();
            const confirmedRef = booking?.booking_reference || targetBookingId || "CONFIRMED";
            const fallbackObj = {
              ...(booking || {}),
              booking_reference: confirmedRef,
              payment_status: "PAID",
              booking_status: "CONFIRMED",
              seats: booking?.seats || selectedSeats.map((s) => s.seatId),
              holder_names: booking?.holder_names || attendeeNames,
            };
            setConfirmedBooking(fallbackObj);
            setError(null);
            fetchBookedSeats();

            setTimeout(() => {
              router.push(`/dashboard?tab=tickets&booking_ref=${encodeURIComponent(confirmedRef)}`);
            }, 2000);
          } finally {
            setFinalizing(false);
            setSubmitting(false);
          }
        },
      });

      rzp.on("payment.failed", (r: any) => {
        void releaseAbandonedCheckout(
          r?.error?.description || "Payment failed — no amount was charged and seats were not booked. Please try again."
        );
      });
      rzp.open();
    } catch (e: any) {
      const msg = e?.message || "";
      if (msg.includes("Insufficient") || msg.includes("409")) {
        setError("Seat conflict: One or more selected seats were just claimed by another user. Updating live seats...");
        fetchBookedSeats();
      } else {
        setError(msg || "Something went wrong while booking your seats.");
      }
      setSubmitting(false);
    }
  };

  // Ensure switching steps (especially tall mobile Step 1 -> shorter Step 2/3)
  // aligns cleanly to the top of the booking wizard instead of leaving the
  // browser clamped near the footer.
  useEffect(() => {
    if (prevStepRef.current === step) return;
    prevStepRef.current = step;
    if (typeof window === "undefined") return;

    const alignToWizardTop = () => {
      const targetTop = heroRef.current
        ? Math.max(0, heroRef.current.offsetTop + heroRef.current.offsetHeight - 64)
        : 0;
      scrollPageTo(targetTop);
    };

    alignToWizardTop();
    const raf = requestAnimationFrame(alignToWizardTop);
    const timer = window.setTimeout(alignToWizardTop, 70);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [step]);

  return (
    <div className="relative min-h-screen bg-[var(--bg)] text-[var(--fg)] overflow-x-clip transition-colors duration-300">
      {/* ── Post-payment verification loader (3–4s): keeps the user on a clear
             "Please wait" state so they never see "Pay Now" again mid-verify ── */}
      {finalizing && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-[var(--scrim)] backdrop-blur-md px-6"
          role="status"
          aria-live="polite"
        >
          <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-3xl border border-[var(--border-strong)] bg-[var(--surface)] p-8 text-center shadow-2xl">
            <Loader2 className="size-10 animate-spin text-red-500" />
            <div>
              <p className="font-display text-lg font-bold text-[var(--fg)]">Please wait…</p>
              <p className="mt-1 text-xs text-[var(--fg-muted)]">
                Confirming your payment and issuing your passes. Do not close or refresh this page.
              </p>
            </div>
            <div className="h-1 w-40 overflow-hidden rounded-full bg-[var(--surface-2)]">
              <span className="block h-full w-1/2 animate-pulse rounded-full bg-red-500" />
            </div>
          </div>
        </div>
      )}

      {/* ═══════════ CINEMATIC HERO BACKDROP & HEADING (From Admin Panel) ═══════════ */}
      <div ref={heroRef} className="relative w-full h-[280px] sm:h-[340px] md:h-[380px] overflow-hidden select-none border-b border-[var(--border)] bg-[#091124]">
        <img
          src={backdropUrl}
          alt={event.title}
          className="size-full object-cover object-center filter brightness-[0.6] contrast-110"
        />
        {/* Cinematic vignette over hero photography — smoothly transitions at bottom edge */}
        <div
          className="absolute inset-0"
          style={{
            background: isLight
              ? "linear-gradient(to top, rgba(15,23,42,0.88) 0%, rgba(15,23,42,0.52) 52%, rgba(15,23,42,0.22) 100%)"
              : "linear-gradient(to top, #091124 0%, rgba(9,17,36,0.62) 52%, transparent 100%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background: isLight
              ? "linear-gradient(to right, rgba(15,23,42,0.72) 0%, transparent 55%, rgba(15,23,42,0.55) 100%)"
              : "linear-gradient(to right, rgba(9,17,36,0.8) 0%, transparent 55%, rgba(9,17,36,0.8) 100%)",
          }}
        />

        {/* Arena Hero Heading */}
        <div className="container-x absolute inset-0 flex flex-col justify-end pb-8 sm:pb-10">
          <div className="max-w-4xl">
            <span className="font-mono text-xs uppercase tracking-[0.3em] text-red-400 font-bold mb-2 flex items-center gap-2">
              <Sparkles className="size-3.5 animate-pulse" /> Official Arena Booking
            </span>
            <h1 className="font-street text-[clamp(2.1rem,5.5vw,4.5rem)] font-extrabold uppercase leading-[0.9] tracking-tight text-white drop-shadow-2xl">
              {event.title}
            </h1>
            {event.venue && (
              <p className="font-mono text-xs text-white/80 mt-2 flex items-center gap-2">
                <MapPin className="size-3.5 text-red-400 shrink-0" />
                <span>{event.venue}</span>
                <span>•</span>
                <span>{eventDay} {eventMonth}</span>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* ═══════════ WIZARD PROGRESS BAR ═══════════ */}
      <div className="border-b border-[var(--border)] bg-[var(--bg-elevated)]/95 backdrop-blur-md sticky top-16 z-20 shadow-xs">
        <div className="container-x flex items-center justify-center gap-5 sm:gap-14 py-3 text-xs font-mono uppercase tracking-widest">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={cn(
              "flex items-center gap-2 pb-1 transition-all cursor-pointer",
              step === 1 ? "text-[var(--primary)] font-bold border-b-2 border-[var(--primary)]" : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
            )}
          >
            <span className={cn("grid size-5 place-items-center rounded-full text-[10px] font-bold", step === 1 ? "bg-[var(--primary)] text-white" : "bg-[var(--surface-2)] text-[var(--fg-muted)]")}>1</span>
            <span>CHOOSE YOUR PLACE</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (selectedSeats.length === 0) return;
              if (!user) {
                router.push(`/login?next=/events/${event._id}/book`);
                return;
              }
              setStep(2);
            }}
            className={cn(
              "flex items-center gap-2 pb-1 transition-all cursor-pointer",
              step === 2 ? "text-[var(--primary)] font-bold border-b-2 border-[var(--primary)]" : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
            )}
          >
            <span className={cn("grid size-5 place-items-center rounded-full text-[10px] font-bold", step === 2 ? "bg-[var(--primary)] text-white" : "bg-[var(--surface-2)] text-[var(--fg-muted)]")}>2</span>
            <span>PAYMENT</span>
          </button>
          <div
            className={cn(
              "flex items-center gap-2 pb-1 transition-all",
              step === 3 ? "text-[var(--success)] font-bold border-b-2 border-[var(--success)]" : "text-[var(--fg-muted)]"
            )}
          >
            <span
              className={cn(
                "grid size-5 place-items-center rounded-full text-[10px] font-bold",
                step === 3 ? "bg-[var(--success)] text-white" : "bg-[var(--surface-2)] text-[var(--fg-muted)]"
              )}
            >
              {step === 3 ? "✓" : "3"}
            </span>
            <span>{step === 3 ? "TICKET CONFIRMED" : "TICKET"}</span>
          </div>
        </div>
      </div>

      {/* Global Status Error */}
      {error && (
        <div className="container-x mt-4">
          <div className="flex items-center gap-2.5 rounded-xl border border-[color-mix(in_srgb,var(--danger)_45%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] p-4 text-xs font-mono text-[var(--danger)]">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        </div>
      )}

      {/* ═══════════ MAIN CONTENT BODY ═══════════ */}
      <div className="w-full max-w-[1560px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-8 2xl:px-10 pt-5 pb-28 sm:pt-8 sm:pb-24 lg:py-12">
        
        {/* ── STEP 1: RESPONSIVE BOOKING ARENA ── */}
        {step === 1 && (
          <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[250px_minmax(0,1fr)_205px] 2xl:grid-cols-[280px_minmax(0,1fr)_230px] gap-5 lg:gap-6 2xl:gap-8 items-start w-full max-w-full min-w-0">
            
            {/* ── LEFT COLUMN (Desktop sticky sidebar; on mobile unwraps via `contents` so Stage/Seats come 1st, Bill 2nd, Poster/Date 3rd) ── */}
            <div className="contents lg:flex lg:flex-col lg:w-full lg:sticky lg:top-24 lg:order-1 min-w-0">
              {/* Block A: Vertical Poster Card & Compact Date Info (bottom on mobile, top of sidebar on desktop) */}
              <div className="order-3 lg:order-1 flex flex-col w-full max-w-[320px] lg:max-w-none mx-auto lg:mx-0">
                <div className="relative overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] shadow-2xl aspect-[2/3] w-full max-w-[280px] mx-auto group">
                  <img
                    src={posterUrl}
                    alt={event.title}
                    className="size-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-red-400">
                      Official Admission
                    </span>
                    <p className="font-bold text-sm text-white truncate">{event.title}</p>
                    <p className="text-[11px] text-white/70 truncate">{event.venue}</p>
                  </div>
                </div>

                {/* Compact Event Date & Info Bar (Visible on mobile/tablet/lg where right column is hidden) */}
                <div className="xl:hidden mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-sm flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 py-1.5 text-center shrink-0">
                      <span className="font-street text-xl font-extrabold text-[var(--fg)] block leading-none">{eventDay}</span>
                      <span className="font-mono text-[10px] font-bold text-[var(--primary)] uppercase tracking-widest block">{eventMonth}</span>
                    </div>
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] text-[var(--primary)] font-bold uppercase tracking-wider block truncate">
                        {event.category || "LIVE ARENA PASS"}
                      </span>
                      <p className="font-bold text-xs text-[var(--fg)] truncate">{event.time || "18:00 IST"}</p>
                      <p className="text-[11px] text-[var(--fg-muted)] truncate">{event.venue}</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Block B: Selected Seats Cart / Bill Summary (2nd on mobile right below Stage/Seats, 2nd in desktop sidebar) */}
              <div className="order-2 lg:order-2 w-full lg:mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-md">
                {/* 5-Minute Hold Timer Banner */}
                {holdSecondsLeft !== null && holdSecondsLeft > 0 && selectedSeats.length > 0 && (
                  <div className="mb-3 rounded-xl border border-[color-mix(in_srgb,var(--danger)_45%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] p-2.5 flex items-center justify-between text-xs font-semibold shadow-sm animate-pulse">
                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--danger)]">
                      <Clock className="size-3.5" />
                      Seats held for:
                    </span>
                    <span className="font-mono text-xs font-black text-[var(--primary)]">
                      {String(Math.floor(holdSecondsLeft / 60)).padStart(2, "0")}:{String(holdSecondsLeft % 60).padStart(2, "0")}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between border-b border-[var(--border)] pb-2 mb-3">
                  <span className="font-mono text-xs uppercase tracking-wider text-[var(--fg-muted)] font-semibold">
                    Selected Seats ({selectedSeats.length})
                  </span>
                  {selectedSeats.length > 0 && (
                    <button
                      type="button"
                      onClick={clearAllSeats}
                      className="text-[11px] font-mono font-semibold text-[var(--danger)] hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {selectedSeats.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[var(--fg-muted)] font-mono">
                    <Armchair className="size-8 mx-auto text-[var(--fg-subtle)] mb-2 animate-bounce" />
                    Click available seats in Platinum, Gold, or General to select
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 max-h-[220px] overflow-y-auto pr-1 custom-scrollbar">
                    {selectedSeats.map((seat) => (
                      <div
                        key={seat.seatId}
                        className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-mono"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[var(--fg)]">{seat.rowCode} row</span>
                          <span className="text-[var(--fg-muted)]">{seat.seatNum}th seat</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-[var(--primary)]">
                            {seat.price === 0 ? "Free" : formatINR(seat.price)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeSeat(seat.seatId)}
                            className="text-[var(--fg-subtle)] hover:text-[var(--danger)] transition-colors cursor-pointer"
                            title="Remove seat"
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-4 pt-3 border-t border-dashed border-[var(--border-strong)] flex items-baseline justify-between">
                  <span className="text-xs text-[var(--fg-muted)] uppercase font-mono">Total:</span>
                  <span className="font-street text-2xl text-[var(--primary)] font-bold">
                    {totalAmount === 0 ? "Free" : formatINR(totalAmount)}
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={clearAllSeats}
                    disabled={selectedSeats.length === 0}
                    className="h-11 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] text-xs font-mono uppercase tracking-wider text-[var(--fg)] hover:bg-[var(--border)] disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    CANCEL
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!user) {
                        router.push(`/login?next=/events/${event._id}/book`);
                        return;
                      }
                      setStep(2);
                    }}
                    disabled={selectedSeats.length === 0}
                    className="h-11 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-mono font-bold uppercase tracking-wider text-white shadow-[0_8px_22px_rgba(239,68,68,0.35)] disabled:opacity-40 transition-all hover:scale-102 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>NEXT</span>
                    <ChevronRight className="size-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* ── CENTER COLUMN: Stage & Category-wise Seating Grid (1st on mobile right under wizard bar) ── */}
            <div className="order-1 lg:order-2 flex flex-col items-center w-full min-w-0 overflow-hidden">
              
              {/* 5-Minute Active Hold Notification */}
              {holdSecondsLeft !== null && holdSecondsLeft > 0 && selectedSeats.length > 0 && (
                <div className="mb-4 inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full border border-[color-mix(in_srgb,var(--danger)_45%,transparent)] bg-[var(--surface)] shadow-md animate-pulse">
                  <Clock className="size-3.5 text-[var(--danger)] shrink-0" />
                  <span className="text-xs font-bold text-[var(--fg)]">
                    Seat Hold: <span className="font-mono text-[var(--primary)] font-black">{String(Math.floor(holdSecondsLeft / 60)).padStart(2, "0")}:{String(holdSecondsLeft % 60).padStart(2, "0")}</span> remaining
                  </span>
                </div>
              )}

              {/* 3D Trapezoid Stage Perspective */}
              <div className="relative mx-auto mb-6 w-full max-w-lg text-center">
                <div
                  className={cn(
                    "relative mx-auto h-12 sm:h-14 w-full rounded-t-lg bg-gradient-to-b from-neutral-200 via-neutral-400 to-neutral-700 flex items-center justify-center overflow-hidden",
                    isLight ? "shadow-[0_14px_30px_rgba(15,23,42,0.14)]" : "shadow-[0_15px_30px_rgba(255,255,255,0.12)]"
                  )}
                  style={{ clipPath: "polygon(14% 0%, 86% 0%, 100% 100%, 0% 100%)" }}
                >
                  <div className="absolute inset-x-0 top-0 h-1 bg-white/80" />
                  <span className="font-mono text-[10px] sm:text-xs font-bold uppercase tracking-[0.35em] text-neutral-900 drop-shadow-sm flex items-center gap-2">
                    <Sparkles className="size-3 text-red-600" /> STAGE / SCREEN THIS WAY
                  </span>
                </div>
                <div className="mx-auto h-7 w-3/4 bg-gradient-to-b from-[var(--border-strong)] to-transparent blur-md pointer-events-none" />
              </div>

              {/* Horizontal Seating Legend directly under Stage */}
              <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 mb-6 py-2.5 px-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-sm text-xs font-mono">
                <div className="flex items-center gap-2">
                  <div className="size-3.5 rounded-t-sm rounded-b-xs bg-[var(--surface-2)] border border-[var(--border-strong)]" />
                  <span className="text-[var(--fg-muted)] font-medium">Available</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="size-3.5 rounded-t-sm rounded-b-xs bg-red-600 border border-red-400 shadow-[0_0_8px_rgba(239,68,68,0.55)]" />
                  <span className="text-[var(--primary)] font-bold">Selected</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="size-3.5 rounded-t-sm rounded-b-xs bg-[var(--border)] border border-[var(--border-strong)] opacity-50" />
                  <span className="text-[var(--fg-subtle)]">Reserved / Taken</span>
                </div>
              </div>

              {/* Seating Categories: Platinum, Gold, Bronze */}
              <div className="w-full min-w-0 flex flex-col gap-6">
                {tiers.map((t) => {
                  const meta = getSeatingZoneMeta(t.category || t.type, t.price);
                  const zoneAccent = isLight ? meta.lightTextColor : meta.themeColor;
                  const isSelectedTier = selectedTierId === t._id;
                  const isSoldOut = (t.available ?? 0) <= 0;
                  const tierSelectedSeats = selectedSeats.filter((s) => s.tierId === t._id || s.tierName === (t.category || t.type));

                  return (
                    <div
                      key={t._id}
                      className={cn(
                        "group relative overflow-hidden rounded-2xl border p-4 sm:p-5 transition-all duration-300 w-full min-w-0",
                        isSelectedTier
                          ? `${meta.borderClass} bg-[var(--surface)]`
                          : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] shadow-sm",
                        isSoldOut && "cursor-not-allowed opacity-45"
                      )}
                      style={{
                        backgroundImage: isSelectedTier ? meta.bgGrad : undefined,
                        boxShadow: isSelectedTier ? `0 0 0 1.5px ${zoneAccent}` : undefined,
                      }}
                    >
                      {/* Active Zone Indicator Ribbon */}
                      {tierSelectedSeats.length > 0 && (
                        <div
                          className="absolute top-0 right-0 rounded-bl-xl px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-950 shadow-md flex items-center gap-1"
                          style={{ background: meta.themeColor }}
                        >
                          <Check className="size-3 stroke-[3]" />
                          <span>{tierSelectedSeats.length} {tierSelectedSeats.length === 1 ? "Seat" : "Seats"} Selected</span>
                        </div>
                      )}

                      {/* Zone Header: Icon, Titles, Price, Capacity */}
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                          <span
                            className="grid size-11 shrink-0 place-items-center rounded-2xl text-xl shadow-sm"
                            style={{ background: meta.badgeBg, border: `1px solid ${zoneAccent}40` }}
                          >
                            {meta.badgeIcon}
                          </span>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="font-display text-base font-bold uppercase tracking-wide text-[var(--fg)]">
                                {t.category || t.type || meta.zoneTitle}
                              </h3>
                              <span
                                className="rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider"
                                style={{ background: meta.badgeBg, color: zoneAccent }}
                              >
                                {meta.badge}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-[var(--fg-muted)] font-mono">
                              {t.description || meta.zoneSubtitle}
                            </p>
                          </div>
                        </div>

                        {/* Price & Seats Left */}
                        <div className="flex items-center gap-4 text-right">
                          <div>
                            <span
                              className="font-street text-xl sm:text-2xl font-bold"
                              style={{ color: t.price === 0 ? "var(--success)" : zoneAccent }}
                            >
                              {t.price === 0 ? "Free" : formatINR(t.price)}
                            </span>
                            <span className="block font-mono text-[10.5px] uppercase tracking-wider text-[var(--fg-subtle)]">
                              {isSoldOut ? "Sold Out" : `${t.available} seats left`}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => !isSoldOut && setSelectedTierId(t._id)}
                            className={cn(
                              "rounded-xl px-3.5 py-1.5 font-mono text-xs font-bold uppercase tracking-wider transition-all cursor-pointer",
                              isSelectedTier
                                ? "bg-[var(--fg)] text-[var(--bg)] shadow-md"
                                : "border border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--fg)] hover:bg-[var(--border)]"
                            )}
                          >
                            {isSelectedTier ? "Active" : "Select"}
                          </button>
                        </div>
                      </div>

                      {/* Interactive Seat Rows for this Category */}
                      {(() => {
                        const tierRows = tierSeatRowsMap.get(t._id) || generateDynamicTierRows(t, 0, [t]);
                        return (
                          <div className="mt-4 pt-3 border-t border-[var(--border)] w-full min-w-0">
                            <div
                              className={cn(
                                "flex flex-col gap-2 overflow-x-auto pb-2 custom-scrollbar max-w-full",
                                tierRows.length > 4 && "max-h-[380px] overflow-y-auto pr-1.5"
                              )}
                            >
                              {tierRows.map((row) => (
                                <div key={row.rowCode} className="flex items-center justify-between gap-3 text-xs font-mono min-w-[460px]">
                                  <span className="w-5 text-center font-bold text-[var(--fg-muted)]">{row.rowCode}</span>

                                  <div className="flex-1 flex items-center justify-center gap-4 sm:gap-6">
                                    {/* Left Wing */}
                                    <div className="flex items-center gap-1.5">
                                      {row.leftSeats.map((seatNum) => {
                                        const seatId = `${row.rowCode}-${String(seatNum).padStart(2, "0")}`;
                                        const isBooked = bookedSeatSet.has(seatId);
                                        const isSelected = selectedSeatMap.has(seatId);

                                        return (
                                          <button
                                            key={seatId}
                                            type="button"
                                            disabled={isBooked}
                                            onClick={() => handleToggleSeat(seatId, row.rowCode, seatNum, t)}
                                            title={`Row ${row.rowCode} · Seat ${seatNum} (${t.category || t.type}: ${t.price === 0 ? "Free" : formatINR(t.price)})${isBooked ? " - ALREADY BOOKED" : ""}`}
                                            className={cn(
                                              "size-6 sm:size-7 rounded-t-md rounded-b-xs transition-all relative flex items-center justify-center font-mono text-[9px] font-semibold cursor-pointer",
                                              isBooked && "bg-[var(--border)] border border-[var(--border)] text-[var(--fg-subtle)] cursor-not-allowed opacity-40",
                                              !isBooked && !isSelected && "bg-[var(--surface-2)] border border-[var(--border-strong)] hover:border-[var(--accent)] hover:scale-110 text-[var(--fg)] hover:bg-[var(--bg-elevated)]",
                                              isSelected && "scale-110 shadow-lg font-bold text-slate-950 animate-pulse"
                                            )}
                                            style={{
                                              backgroundColor: isSelected ? meta.themeColor : undefined,
                                              borderColor: isSelected ? meta.themeColor : undefined,
                                              boxShadow: isSelected ? `0 0 12px ${meta.themeColor}` : undefined,
                                            }}
                                          >
                                            <span>{seatNum}</span>
                                          </button>
                                        );
                                      })}
                                    </div>

                                    {/* Center Block */}
                                    <div className="flex items-center gap-1.5">
                                      {row.centerSeats.map((seatNum) => {
                                        const seatId = `${row.rowCode}-${String(seatNum).padStart(2, "0")}`;
                                        const isBooked = bookedSeatSet.has(seatId);
                                        const isSelected = selectedSeatMap.has(seatId);

                                        return (
                                          <button
                                            key={seatId}
                                            type="button"
                                            disabled={isBooked}
                                            onClick={() => handleToggleSeat(seatId, row.rowCode, seatNum, t)}
                                            title={`Row ${row.rowCode} · Seat ${seatNum} (${t.category || t.type}: ${t.price === 0 ? "Free" : formatINR(t.price)})${isBooked ? " - ALREADY BOOKED" : ""}`}
                                            className={cn(
                                              "size-6 sm:size-7 rounded-t-md rounded-b-xs transition-all relative flex items-center justify-center font-mono text-[9px] font-semibold cursor-pointer",
                                              isBooked && "bg-[var(--border)] border border-[var(--border)] text-[var(--fg-subtle)] cursor-not-allowed opacity-40",
                                              !isBooked && !isSelected && "bg-[var(--surface-2)] border border-[var(--border-strong)] hover:border-[var(--accent)] hover:scale-110 text-[var(--fg)] hover:bg-[var(--bg-elevated)]",
                                              isSelected && "scale-110 shadow-lg font-bold text-slate-950 animate-pulse"
                                            )}
                                            style={{
                                              backgroundColor: isSelected ? meta.themeColor : undefined,
                                              borderColor: isSelected ? meta.themeColor : undefined,
                                              boxShadow: isSelected ? `0 0 12px ${meta.themeColor}` : undefined,
                                            }}
                                          >
                                            <span>{seatNum}</span>
                                          </button>
                                        );
                                      })}
                                    </div>

                                    {/* Right Wing */}
                                    <div className="flex items-center gap-1.5">
                                      {row.rightSeats.map((seatNum) => {
                                        const seatId = `${row.rowCode}-${String(seatNum).padStart(2, "0")}`;
                                        const isBooked = bookedSeatSet.has(seatId);
                                        const isSelected = selectedSeatMap.has(seatId);

                                        return (
                                          <button
                                            key={seatId}
                                            type="button"
                                            disabled={isBooked}
                                            onClick={() => handleToggleSeat(seatId, row.rowCode, seatNum, t)}
                                            title={`Row ${row.rowCode} · Seat ${seatNum} (${t.category || t.type}: ${t.price === 0 ? "Free" : formatINR(t.price)})${isBooked ? " - ALREADY BOOKED" : ""}`}
                                            className={cn(
                                              "size-6 sm:size-7 rounded-t-md rounded-b-xs transition-all relative flex items-center justify-center font-mono text-[9px] font-semibold cursor-pointer",
                                              isBooked && "bg-[var(--border)] border border-[var(--border)] text-[var(--fg-subtle)] cursor-not-allowed opacity-40",
                                              !isBooked && !isSelected && "bg-[var(--surface-2)] border border-[var(--border-strong)] hover:border-[var(--accent)] hover:scale-110 text-[var(--fg)] hover:bg-[var(--bg-elevated)]",
                                              isSelected && "scale-110 shadow-lg font-bold text-slate-950 animate-pulse"
                                            )}
                                            style={{
                                              backgroundColor: isSelected ? meta.themeColor : undefined,
                                              borderColor: isSelected ? meta.themeColor : undefined,
                                              boxShadow: isSelected ? `0 0 12px ${meta.themeColor}` : undefined,
                                            }}
                                          >
                                            <span>{seatNum}</span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  <span className="w-5 text-center font-bold text-[var(--fg-muted)]">{row.rowCode}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Tier Perks Bar */}
                      <div className="mt-3 pt-2.5 border-t border-[var(--border)] flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-[var(--fg-muted)]">
                        {meta.perks.slice(0, 3).map((perk) => (
                          <span key={perk} className="inline-flex items-center gap-1">
                            <Check className="size-3 text-[var(--success)]" />
                            <span>{perk}</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

            </div>

            {/* ── RIGHT COLUMN: Date, Time, Type & Seat Legend (Visible on xl+ screens) ── */}
            <div className="hidden xl:flex xl:order-3 flex-col gap-4 w-full max-w-[205px] 2xl:max-w-[230px] min-w-0 shrink-0 sticky top-24">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 2xl:p-4 w-full min-w-0 overflow-hidden shadow-lg">
                
                {/* Date Box */}
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--fg-subtle)] block">Date:</span>
                <div className="mt-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] p-2.5 2xl:p-3 text-center shadow-xs">
                  <span className="font-street text-2xl 2xl:text-3xl font-extrabold text-[var(--fg)] block leading-none">{eventDay}</span>
                  <span className="font-mono text-[10.5px] 2xl:text-xs font-bold text-[var(--primary)] uppercase tracking-widest mt-1 block truncate">{eventMonth} {eventYear}</span>
                </div>

                {/* Time */}
                <div className="mt-3.5">
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--fg-subtle)] block">Time:</span>
                  <span className="font-bold text-xs 2xl:text-sm text-[var(--fg)] mt-0.5 block truncate">{event.time || "18:00 IST"}</span>
                </div>

                {/* Type / Category */}
                <div className="mt-3.5">
                  <span className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--fg-subtle)] block">Type:</span>
                  <span className="font-bold text-[11px] 2xl:text-xs text-[var(--primary)] uppercase tracking-wider mt-0.5 block truncate">
                    {event.category || "LIVE ARENA PASS"}
                  </span>
                </div>

                {/* Live Arena Sync Status */}
                <div className="mt-3.5 pt-3 border-t border-[var(--border)] flex items-center gap-2 text-[10px] 2xl:text-[10.5px] font-mono font-semibold text-[var(--success)]">
                  <span className="size-2 rounded-full bg-[var(--success)] animate-pulse shrink-0" />
                  <span className="truncate">Real-time Seat Lock</span>
                </div>

                {/* Seating Legend */}
                <div className="mt-3.5 pt-3 border-t border-[var(--border)] flex flex-col gap-2 text-[10.5px] 2xl:text-xs font-mono">
                  <div className="flex items-center gap-2">
                    <div className="size-3.5 shrink-0 rounded-t-sm rounded-b-xs bg-[var(--surface-2)] border border-[var(--border-strong)]" />
                    <span className="text-[var(--fg-muted)] truncate">Available</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="size-3.5 shrink-0 rounded-t-sm rounded-b-xs bg-red-600 border border-red-400 shadow-[0_0_8px_rgba(239,68,68,0.55)]" />
                    <span className="text-[var(--primary)] font-bold truncate">Selected</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="size-3.5 shrink-0 rounded-t-sm rounded-b-xs bg-[var(--border)] border border-[var(--border-strong)] opacity-50" />
                    <span className="text-[var(--fg-subtle)] truncate">Reserved / Taken</span>
                  </div>
                </div>
              </div>
            </div>

          </div>
        )}

        {/* ── STEP 2: GUEST DETAILS & PAYMENT METHOD ── */}
        {step === 2 && (
          <div className="max-w-3xl mx-auto pb-24 sm:pb-16 min-h-[65vh]">
            <div className="rounded-3xl border border-[var(--border-strong)] bg-[var(--surface)] p-6 sm:p-9 shadow-2xl">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
                <div>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--fg-muted)] hover:text-[var(--fg)] mb-2 cursor-pointer"
                  >
                    <ArrowLeft className="size-3.5" /> Back to Seat Map
                  </button>
                  <h2 className="font-street text-2xl sm:text-3xl font-bold uppercase text-[var(--fg)]">
                    Guest Details &amp; Payment
                  </h2>
                </div>
                <div className="text-right">
                  <span className="text-xs font-mono text-[var(--fg-subtle)] block">Amount Payable:</span>
                  <span className="font-street text-2xl font-bold text-[var(--primary)]">
                    {totalAmount === 0 ? "Free Entry" : formatINR(totalAmount)}
                  </span>
                </div>
              </div>

              {/* 5-Minute Hold Countdown Banner */}
              {holdSecondsLeft !== null && holdSecondsLeft > 0 && (
                <div className="mt-4 rounded-2xl border border-[color-mix(in_srgb,var(--danger)_45%,transparent)] bg-[color-mix(in_srgb,var(--danger)_10%,transparent)] p-3.5 flex items-center justify-between text-xs sm:text-sm font-semibold text-[var(--fg)] shadow-sm">
                  <div className="flex items-center gap-2">
                    <Clock className="size-4 text-[var(--danger)] shrink-0 animate-pulse" />
                    <span>Seats reserved for checkout:</span>
                  </div>
                  <div className="flex items-center gap-1.5 bg-[var(--surface)] border border-[color-mix(in_srgb,var(--danger)_45%,transparent)] px-3 py-1 rounded-full font-mono text-xs sm:text-sm font-black text-[var(--primary)]">
                    ⏱️ {String(Math.floor(holdSecondsLeft / 60)).padStart(2, "0")}:{String(holdSecondsLeft % 60).padStart(2, "0")}
                  </div>
                </div>
              )}

              {/* Selected Seats Review */}
              <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4">
                <span className="font-mono text-xs uppercase tracking-wider text-[var(--fg-muted)] block mb-2">
                  Reserved Seats ({selectedSeats.length}):
                </span>
                <div className="flex flex-wrap gap-2">
                  {selectedSeats.map((seat) => (
                    <span
                      key={seat.seatId}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1 font-mono text-xs font-bold text-[var(--fg)]"
                    >
                      {seat.seatId} ({seat.tierName} · {seat.price === 0 ? "Free" : formatINR(seat.price)})
                    </span>
                  ))}
                </div>
              </div>

              {/* Attendee Names Input */}
              <div className="mt-6">
                <label className="font-mono text-xs uppercase tracking-wider text-[var(--fg)] font-semibold block mb-1">
                  Attendee Full Names <span className="text-[var(--danger)]">*</span>
                </label>
                <p className="font-mono text-[11px] text-[var(--fg-subtle)] mb-2">
                  Required for every seat — the single QR admits all {selectedSeats.length} by name at the gate.
                </p>
                <div className="space-y-2.5">
                  {selectedSeats.map((seat, i) => (
                    <div key={seat.seatId} className="flex items-center gap-3">
                      <span className="w-16 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2 py-2 font-mono text-xs font-bold text-center text-[var(--primary)]">
                        {seat.seatId}
                      </span>
                      <input
                        ref={(el) => { attendeeInputRefs.current[i] = el; }}
                        type="text"
                        required
                        aria-required="true"
                        aria-label={`Full name for seat ${seat.seatId}`}
                        autoComplete={i === 0 ? "name" : "off"}
                        value={attendeeNames[i] ?? ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          setAttendeeNames((prev) => {
                            const next = [...prev];
                            next[i] = val;
                            return next;
                          });
                          if (error) setError(null);
                        }}
                        placeholder={i === 0 ? user?.name || "Primary Attendee Name" : `Guest ${i + 1} Name`}
                        className="h-11 flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 font-mono text-xs text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--primary)] focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Payment Mode Selector */}
              <div className="mt-8 pt-6 border-t border-[var(--border)]">
                {totalAmount === 0 ? (
                  <div className="rounded-2xl border border-[color-mix(in_srgb,var(--success)_45%,transparent)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] p-5 text-center">
                    <span className="text-2xl mb-1 block">🎁</span>
                    <span className="font-mono text-sm font-bold text-[var(--success)] block uppercase tracking-wide">
                      Free Entry Admission Pass
                    </span>
                    <p className="font-mono text-xs text-[var(--fg-muted)] mt-1 max-w-md mx-auto">
                      No payment required for this reservation. Click below to issue your verified cryptographic QR Admission Passes instantly.
                    </p>
                  </div>
                ) : (
                  <>
                    <label className="font-mono text-xs uppercase tracking-wider text-[var(--fg)] font-semibold block mb-3">
                      Select Payment Method:
                    </label>
                    <div className={cn("grid gap-4", cashOnVenueAllowed ? "grid-cols-2" : "grid-cols-1")}>
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("ONLINE")}
                        className={cn(
                          "flex flex-col items-center justify-center p-4 rounded-2xl border text-center transition-all cursor-pointer",
                          paymentMethod === "ONLINE"
                            ? "border-[var(--primary)] bg-[color-mix(in_srgb,var(--primary)_10%,transparent)] text-[var(--fg)] shadow-[0_0_20px_rgba(239,68,68,0.18)]"
                            : "border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--fg-muted)] hover:border-[var(--border-strong)]"
                        )}
                      >
                        <CreditCard className="size-6 mb-1.5 text-[var(--primary)]" />
                        <span className="font-mono text-xs font-bold uppercase text-[var(--fg)]">Online Payment</span>
                        <span className="font-mono text-[10px] text-[var(--fg-subtle)] mt-0.5">UPI / QR, Cards, NetBanking</span>
                      </button>

                      {cashOnVenueAllowed && (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("CASH")}
                          className={cn(
                            "flex flex-col items-center justify-center p-4 rounded-2xl border text-center transition-all cursor-pointer",
                            paymentMethod === "CASH"
                              ? "border-amber-500 bg-amber-500/12 text-[var(--fg)] shadow-[0_0_20px_rgba(251,191,36,0.18)]"
                              : "border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--fg-muted)] hover:border-[var(--border-strong)]"
                          )}
                        >
                          <Banknote className="size-6 mb-1.5 text-amber-500" />
                          <span className="font-mono text-xs font-bold uppercase text-[var(--fg)]">Cash Spot Pass</span>
                          <span className="font-mono text-[10px] text-[var(--fg-subtle)] mt-0.5">Pay in Cash at Venue Gate</span>
                        </button>
                      )}
                    </div>
                  </>
                )}

                <div className="mt-8">
                  <button
                    type="button"
                    onClick={handleExecuteBooking}
                    disabled={submitting}
                    className={cn(
                      "w-full h-12 rounded-xl font-mono text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50",
                      paymentMethod === "CASH" && totalAmount > 0
                        ? "bg-amber-500 hover:bg-amber-400 text-neutral-950 shadow-[0_8px_24px_rgba(245,158,11,0.35)]"
                        : "bg-red-600 hover:bg-red-500 text-white shadow-[0_8px_24px_rgba(239,68,68,0.4)]"
                    )}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        <span>Securing Your Passes...</span>
                      </>
                    ) : (
                      <>
                        <Ticket className="size-4" />
                        <span>
                          {totalAmount === 0
                            ? "Confirm Free Registration & Issue Passes"
                            : paymentMethod === "ONLINE"
                            ? `Confirm & Pay ${formatINR(totalAmount)}`
                            : `Confirm Cash Spot Pass (Pay ${formatINR(totalAmount)} at Gate)`}
                        </span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── STEP 3: BOOKING CONFIRMATION & TICKET ── */}
        {step === 3 && confirmedBooking && (
          <div className="max-w-2xl mx-auto pb-24 sm:pb-16 min-h-[65vh]">
            <div className="rounded-3xl border border-[color-mix(in_srgb,var(--success)_45%,transparent)] bg-[var(--surface)] p-6 sm:p-9 shadow-2xl text-center">
              <div className="grid size-14 place-items-center rounded-full bg-[color-mix(in_srgb,var(--success)_16%,transparent)] text-[var(--success)] mx-auto border border-[color-mix(in_srgb,var(--success)_40%,transparent)] shadow-lg">
                <Check className="size-8 stroke-[3]" />
              </div>

              <span className="font-mono text-xs uppercase tracking-widest text-[var(--success)] font-bold block mt-4">
                Booking Confirmed
              </span>
              <h2 className="font-street text-3xl sm:text-4xl font-extrabold uppercase text-[var(--fg)] mt-1">
                Your Seats are Reserved!
              </h2>

              <p className="mt-2 text-xs font-mono text-[var(--fg-muted)]">
                Booking Reference: <span className="font-bold text-[var(--fg)] text-sm">#{confirmedBooking.booking_reference}</span>
              </p>

              <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--success)_40%,transparent)] bg-[color-mix(in_srgb,var(--success)_12%,transparent)] px-4 py-1.5 text-xs font-mono font-semibold text-[var(--success)]">
                <Loader2 className="size-3.5 animate-spin" />
                <span>Redirecting to your passes in Dashboard...</span>
              </div>

              <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4 text-xs font-mono text-left">
                <div className="flex justify-between border-b border-[var(--border)] pb-2 mb-2">
                  <span className="text-[var(--fg-muted)]">Event</span>
                  <span className="text-[var(--fg)] font-bold">{event.title}</span>
                </div>
                <div className="flex justify-between border-b border-[var(--border)] pb-2 mb-2">
                  <span className="text-[var(--fg-muted)]">Assigned Seats</span>
                  <span className="text-[var(--primary)] font-bold">
                    {(confirmedBooking.seats && confirmedBooking.seats.length > 0
                      ? confirmedBooking.seats
                      : selectedSeats.map((s) => s.seatId)
                    ).join(", ")}
                  </span>
                </div>
                <div className="border-b border-[var(--border)] pb-2 mb-2">
                  <span className="text-[var(--fg-muted)] block mb-1.5">
                    Attendees on this QR ({
                      (confirmedBooking.seats && confirmedBooking.seats.length > 0
                        ? confirmedBooking.seats
                        : selectedSeats
                      ).length
                    })
                  </span>
                  <div className="space-y-1">
                    {(confirmedBooking.holder_names && confirmedBooking.holder_names.length > 0
                      ? confirmedBooking.holder_names
                      : attendeeNames
                    ).map((name: string, i: number) => {
                      const seatCode = (confirmedBooking.seats?.[i]) || selectedSeats[i]?.seatId || `Seat ${i + 1}`;
                      return (
                        <div key={i} className="flex items-center justify-between gap-3">
                          <span className="text-[var(--fg)] font-semibold truncate">
                            {(name || "").trim() || `Guest ${i + 1}`}
                          </span>
                          <span className="text-[var(--fg-muted)] shrink-0">{seatCode}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="flex justify-between border-b border-[var(--border)] pb-2 mb-2">
                  <span className="text-[var(--fg-muted)]">Payment Status</span>
                  <span className={paymentMethod === "CASH" ? "text-amber-500 font-bold" : "text-[var(--success)] font-bold"}>
                    {paymentMethod === "CASH" ? "CASH PENDING AT VENUE" : "PAID & CONFIRMED"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--fg-muted)]">Venue</span>
                  <span className="text-[var(--fg)]">{event.venue}</span>
                </div>
              </div>

              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
                <Link
                  href={`/dashboard?tab=tickets&booking_ref=${encodeURIComponent(confirmedBooking.booking_reference || "")}`}
                  className="h-11 px-8 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-mono font-bold uppercase tracking-wider text-white shadow-lg flex items-center justify-center gap-2 w-full sm:w-auto"
                >
                  <Ticket className="size-4" /> View Passes in Dashboard
                </Link>
                <Link
                  href="/events"
                  className="h-11 px-6 rounded-xl border border-[var(--border-strong)] text-xs font-mono uppercase tracking-wider text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center justify-center w-full sm:w-auto"
                >
                  Back to All Events
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* ═══════════ SHOW INFORMATION & DETAILS (Below Arena) ═══════════ */}
        <section className="mt-16 border-t border-[var(--border)] pt-12">
          <div className="max-w-4xl mx-auto">
            <div className="flex items-center gap-2 font-mono text-xs text-[var(--primary)] font-bold uppercase tracking-widest mb-2">
              <Info className="size-4" /> Show Information &amp; Guidelines
            </div>
            <h2 className="font-street text-3xl font-extrabold uppercase text-[var(--fg)] mb-6">
              About {event.title}
            </h2>

            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 shadow-sm text-sm text-[var(--fg-muted)] leading-relaxed">
              <FormattedDescription content={event.description} />
            </div>

            {/* Quick Fact Grid */}
            <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
                <Calendar className="size-4 text-[var(--primary)] mb-1" />
                <span className="font-mono text-[10px] text-[var(--fg-subtle)] uppercase block">Event Date</span>
                <span className="font-bold text-xs text-[var(--fg)] mt-0.5 block">{formatEventDate(event.date)}</span>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
                <Clock className="size-4 text-amber-500 mb-1" />
                <span className="font-mono text-[10px] text-[var(--fg-subtle)] uppercase block">Start Time</span>
                <span className="font-bold text-xs text-[var(--fg)] mt-0.5 block">{event.time || "18:00 IST"}</span>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
                <MapPin className="size-4 text-sky-500 mb-1" />
                <span className="font-mono text-[10px] text-[var(--fg-subtle)] uppercase block">Location</span>
                <span className="font-bold text-xs text-[var(--fg)] mt-0.5 block truncate">{event.venue}</span>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
                <ShieldCheck className="size-4 text-[var(--success)] mb-1" />
                <span className="font-mono text-[10px] text-[var(--fg-subtle)] uppercase block">Gate Entry</span>
                <span className="font-bold text-xs text-[var(--fg)] mt-0.5 block">QR Scan Pass</span>
              </div>
            </div>

            {/* Optional Backend-Driven Event Information Fields */}
            {(() => {
              const youShouldKnow = String(event.you_should_know || "").trim();
              const termsText = String(event.terms_and_conditions || "").trim();
              const cwu = event.connect_with_us && typeof event.connect_with_us === "object" ? event.connect_with_us : null;
              const socials = [
                { label: "Facebook", url: cwu?.facebook?.trim() },
                { label: "Instagram", url: cwu?.instagram?.trim() },
                { label: "X (Twitter)", url: cwu?.twitter?.trim() },
                { label: "LinkedIn", url: cwu?.linkedin?.trim() },
              ].filter((s): s is { label: string; url: string } => Boolean(s.url));

              if (!youShouldKnow && !termsText && socials.length === 0) return null;

              return (
                <div className="mt-8 space-y-5">
                  {youShouldKnow && (
                    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
                      <h3 className="font-street text-lg font-bold uppercase text-[var(--fg)] mb-2.5 flex items-center gap-2">
                        <Info className="size-4 text-amber-500" /> You Should Know
                      </h3>
                      <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--fg-muted)]">
                        {youShouldKnow}
                      </p>
                    </div>
                  )}

                  {socials.length > 0 && (
                    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
                      <h3 className="font-street text-lg font-bold uppercase text-[var(--fg)] mb-3">
                        Connect With Us
                      </h3>
                      <div className="flex flex-wrap gap-2.5">
                        {socials.map((s) => (
                          <a
                            key={s.label}
                            href={s.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-bold text-[var(--fg)] transition-colors hover:border-[var(--primary)] hover:text-[var(--primary)]"
                          >
                            {s.label}
                            <ChevronRight className="size-3.5" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {termsText && (
                    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm">
                      <h3 className="font-street text-lg font-bold uppercase text-[var(--fg)] mb-2.5 flex items-center gap-2">
                        <ShieldCheck className="size-4 text-[var(--primary)]" /> Terms &amp; Conditions
                      </h3>
                      <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--fg-muted)]">
                        {termsText}
                      </p>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </section>

        {/* ═══════════ RELATED EVENTS SECTION ═══════════ */}
        {related && related.length > 0 && (
          <section className="mt-16 border-t border-[var(--border)] pt-12">
            <div className="max-w-5xl mx-auto">
              <div className="flex items-end justify-between gap-6 mb-8">
                <div>
                  <span className="font-mono text-xs uppercase tracking-[0.25em] text-[var(--primary)] font-bold block mb-1">
                    Discover More Shows
                  </span>
                  <h3 className="font-street text-3xl font-extrabold uppercase text-[var(--fg)]">
                    You May Also Like
                  </h3>
                </div>
                <Link
                  href="/events"
                  className="hidden shrink-0 items-center gap-2 font-mono text-xs uppercase tracking-widest text-[var(--fg-muted)] hover:text-[var(--fg)] sm:inline-flex"
                >
                  All Events <ChevronRight className="size-4" />
                </Link>
              </div>

              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {related.map((r, i) => (
                  <EventCard key={r._id} ev={r} index={i} />
                ))}
              </div>
            </div>
          </section>
        )}

      </div>
    </div>
  );
}
