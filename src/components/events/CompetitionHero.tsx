"use client";

import { motion, useScroll, useTransform } from "framer-motion";
import { useRef, useMemo, useState } from "react";
import Link from "next/link";
import {
  Trophy, Calendar, Clock, Users, ArrowDown, ChevronRight,
  Radio, Sparkles, CheckCircle2, ShieldCheck, Ticket, Share2
} from "lucide-react";
import { formatEventDate, formatINR, imageFor, cn } from "@/lib/utils";
import { getCompetitionLifecycle, isAudienceVotingOpen } from "@/lib/competition-lifecycle";
import { useLiteMotion } from "@/components/motion/Reveal";
import ShareCompetitionModal from "@/components/events/ShareCompetitionModal";

interface CompetitionHeroProps {
  comp: {
    _id?: string;
    id?: string;
    title?: string;
    name?: string;
    description?: string;
    category?: string;
    categories?: any[];
    type?: string;
    prize?: string;
    participation_fee?: number;
    fee?: number;
    start_date?: string;
    end_date?: string;
    registration_start_date?: string;
    registration_deadline?: string;
    submission_deadline?: string;
    start_time?: string;
    time?: string;
    end_time?: string;
    min_age?: number;
    max_age?: number;
    max_participants?: number;
    card_image_url?: string | null;
    banner_image_url?: string | null;
    banner_url?: string | null;
    image_url?: string | null;
    voting_status?: string;
    judging_status?: string;
    result_status?: string;
    results_published?: boolean;
    audience_voting_enabled?: boolean;
    judge_scoring_enabled?: boolean;
  };
}

export default function CompetitionHero({ comp }: CompetitionHeroProps) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], ["0%", "25%"]);
  const opacity = useTransform(scrollYProgress, [0, 0.8], [1, 0.1]);
  // Scroll-linked transforms run on the main thread and trail native touch
  // scrolling, which reads as jitter on phones — keep the hero static there.
  const lite = useLiteMotion();

  const lifecycle = getCompetitionLifecycle(comp);

  const title = comp.title || comp.name || "Talent Competition";
  const heroSubtitle = useMemo(() => {
    if (!comp.description) return "";
    return comp.description
      .replace(/[━─—_\-=*#✨🏆💎💰🔥\n]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }, [comp.description]);
  const category = comp.category || comp.type || "Official Contest";
  const fee = comp.participation_fee ?? comp.fee ?? 0;
  const isResultsPublished = lifecycle.isResultsOut;

  const categoryPrices = useMemo(() => {
    const cats = (comp as any)?.categories;
    if (!Array.isArray(cats)) return [];
    return cats
      .map((c: any) => (c?.price != null && !isNaN(Number(c.price)) ? Number(c.price) : null))
      .filter((p: any): p is number => p !== null);
  }, [(comp as any)?.categories]);

  const priceDisplay = useMemo(() => {
    if (categoryPrices.length > 0) {
      const minP = Math.min(...categoryPrices);
      const maxP = Math.max(...categoryPrices);
      if (minP === maxP) {
        return minP > 0 ? formatINR(minP) : "Free Entry";
      }
      return `${formatINR(minP)} – ${formatINR(maxP)}`;
    }
    return fee > 0 ? formatINR(fee) : "Free Entry";
  }, [categoryPrices, fee]);

  // Dynamic 16:9 (Desktop/Card) and 9:16 (Mobile/Banner) image sources
  const desktopImg = comp.card_image_url || comp.image_url || "";
  const mobileImg = comp.banner_image_url || comp.banner_url || desktopImg;
  const fallbackImg = imageFor(desktopImg, 6);

  const compId = comp._id || comp.id;
  const [shareOpen, setShareOpen] = useState(false);

  return (
    <section
      ref={ref}
      className="relative isolate min-h-[58vh] sm:min-h-[64vh] lg:min-h-[70vh] flex items-end overflow-hidden noise bg-black/95 pt-28 pb-12 sm:pb-16"
    >
      {/* ── Top-right Floating Quick-Share Action ── */}
      <button
        type="button"
        onClick={() => setShareOpen(true)}
        className="cursor-pointer absolute top-24 sm:top-28 right-4 sm:right-8 z-30 flex items-center gap-2 rounded-full border border-white/20 bg-black/60 hover:bg-black/85 px-3.5 py-1.5 text-xs font-bold text-white backdrop-blur-xl transition-all shadow-lg hover:border-amber-400/60 active:scale-95 group"
        title="Share this competition"
      >
        <Share2 className="size-3.5 text-amber-400 group-hover:scale-110 transition-transform" />
        <span className="hidden sm:inline">Share</span>
      </button>

      {/* ── Background Media Container with Dual 16:9 & 9:16 support ── */}
      <motion.div style={lite ? undefined : { y }} className="absolute inset-0 -z-20 size-full overflow-hidden">
        <picture className="size-full">
          {mobileImg && (
            <source media="(max-width: 640px)" srcSet={mobileImg} />
          )}
          <img
            src={desktopImg || fallbackImg}
            alt={title}
            className="size-full object-cover object-center filter brightness-[0.72] contrast-[1.08] transition-all duration-700"
          />
        </picture>
      </motion.div>

      {/* ── Ambient Gradient Glow & Vignette Scrims ── */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-gradient-to-t from-black via-black/60 to-black/30"
      />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 opacity-35 mix-blend-overlay"
        style={{ background: "var(--grad-brand)" }}
      />
      <div
        aria-hidden
        className="absolute bottom-0 left-0 right-0 h-10 bg-gradient-to-t from-[var(--bg)] to-transparent -z-10"
      />

      {/* ── Content Container (Ultra Pro, Elegant Scale) ── */}
      <motion.div style={lite ? undefined : { opacity }} className="container-x relative z-10 w-full">
        <div className="max-w-4xl">
          {/* ── Badges & Live Status Row ── */}
          <div className="flex flex-wrap items-center gap-2.5 mb-3.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white backdrop-blur-md shadow-sm">
              <Sparkles className="size-3 text-amber-400" />
              {category}
            </span>

            {lifecycle.isResultsOut ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/20 px-3 py-1 text-[11px] font-bold text-emerald-300 backdrop-blur-md">
                <CheckCircle2 className="size-3" /> Certified Results Out
              </span>
            ) : lifecycle.isLive ? (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/45 bg-orange-500/25 px-3 py-1 text-[11px] font-bold text-orange-200 backdrop-blur-md animate-pulse">
                  <span className="size-2 rounded-full bg-white animate-ping" />
                  <Radio className="size-3 text-rose-400" /> LIVE NOW
                </span>
                {lifecycle.canRegister && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/20 px-3 py-1 text-[11px] font-semibold text-emerald-300 backdrop-blur-md">
                    <CheckCircle2 className="size-3 text-emerald-400" /> Registration Open
                  </span>
                )}
              </>
            ) : lifecycle.isRegistrationOpen ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/20 px-3 py-1 text-[11px] font-semibold text-emerald-300 backdrop-blur-md">
                <CheckCircle2 className="size-3 text-emerald-400" /> Registration Open
              </span>
            ) : lifecycle.isRegClosed && !lifecycle.isEnded ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/20 px-3 py-1 text-[11px] font-bold text-amber-300 backdrop-blur-md">
                <Clock className="size-3 text-amber-400" /> Registration Closed • Starts {comp.start_date ? formatEventDate(comp.start_date) : "Soon"}
              </span>
            ) : lifecycle.isRegUpcoming ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/40 bg-sky-500/20 px-3 py-1 text-[11px] font-bold text-sky-300 backdrop-blur-md">
                <Calendar className="size-3 text-sky-400" /> Reg Opens {comp.registration_start_date ? formatEventDate(comp.registration_start_date) : "Soon"}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-500/30 bg-neutral-500/15 px-3 py-1 text-[11px] font-medium text-neutral-300 backdrop-blur-md">
                <ShieldCheck className="size-3 text-neutral-400" /> Competition Concluded
              </span>
            )}

            {comp.prize && (
              <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold text-[var(--on-accent)] shadow-md" style={{ background: "var(--grad-brand)" }}>
                <Trophy className="size-3" /> {comp.prize}
              </span>
            )}
          </div>

          {/* ── Premium Refined Title ── */}
          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="font-display text-[clamp(1.8rem,4.5vw,3.25rem)] font-extrabold leading-[1.12] tracking-tight text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.8)]"
          >
            {title}
          </motion.h1>

          {/* ── Subtitle / Excerpt ── */}
          {heroSubtitle && (
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="mt-3 max-w-2xl text-xs sm:text-sm text-neutral-300/90 line-clamp-2 leading-relaxed"
            >
              {heroSubtitle}
            </motion.p>
          )}

          {/* ── Glassmorphism Metadata Bar ── */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2.5 rounded-2xl border border-white/10 bg-black/40 px-4 py-3 backdrop-blur-lg text-xs text-neutral-300"
          >
            {comp.start_date && (
              <div className="flex items-center gap-2">
                <Calendar className={cn("size-4", lifecycle.isLive ? "text-rose-400 animate-pulse" : "text-[var(--accent)]")} />
                <span>
                  {lifecycle.isLive ? (
                    <strong className="font-bold text-rose-300">Live Right Now</strong>
                  ) : (
                    <>
                      Starts <strong className="font-semibold text-white">{formatEventDate(comp.start_date)}{comp.start_time || comp.time ? ` at ${comp.start_time || comp.time}` : ""}</strong>
                    </>
                  )}
                </span>
              </div>
            )}

            {comp.registration_deadline ? (
              <div className="flex items-center gap-2">
                <Clock className={cn("size-4", lifecycle.isRegClosed ? "text-amber-400" : "text-emerald-400")} />
                <span>
                  {lifecycle.isRegClosed ? (
                    <>Reg Closed <strong className="font-semibold text-amber-200">{formatEventDate(comp.registration_deadline)}</strong></>
                  ) : (
                    <>Register by <strong className="font-semibold text-white">{formatEventDate(comp.registration_deadline)}</strong></>
                  )}
                </span>
              </div>
            ) : lifecycle.isRegistrationOpen ? (
              <div className="flex items-center gap-2">
                <Clock className="size-4 text-emerald-400" />
                <span>
                  <strong className="font-semibold text-emerald-300">Open Registration</strong> (No Deadline)
                </span>
              </div>
            ) : null}

            <div className="flex items-center gap-2">
              <Ticket className="size-4 text-emerald-400" />
              <span>
                Entry Fee: <strong className="font-extrabold text-amber-300 text-sm tracking-wide">{priceDisplay}</strong>
                {categoryPrices.length > 1 && (
                  <span className="ml-1 text-[10.5px] font-normal text-neutral-300">
                    (category-wise)
                  </span>
                )}
              </span>
            </div>

            {(comp.min_age != null || comp.max_age != null) && (
              <div className="flex items-center gap-2">
                <Users className="size-4 text-sky-400" />
                <span>
                  Eligibility: <strong className="font-semibold text-white">
                    {comp.min_age && comp.max_age
                      ? `Ages ${comp.min_age}–${comp.max_age}`
                      : comp.min_age
                      ? `Min age ${comp.min_age}`
                      : `Up to age ${comp.max_age}`}
                  </strong>
                </span>
              </div>
            )}
          </motion.div>

          {/* ── Category Division Badges Strip ── */}
          {Array.isArray((comp as any)?.categories) && (comp as any).categories.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.22 }}
              className="mt-3.5 flex flex-wrap items-center gap-2"
            >
              <span className="text-[11px] font-bold text-white/80 uppercase tracking-wider mr-1">
                Divisions:
              </span>
              {(comp as any).categories.map((cat: any, idx: number) => {
                const cName = typeof cat === "string" ? cat : cat?.name;
                const cPrice = cat?.price !== undefined && cat?.price !== null && !isNaN(Number(cat.price))
                  ? Number(cat.price)
                  : (comp.participation_fee ?? comp.fee ?? 0);
                return (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/55 px-3 py-1 text-xs font-semibold text-white backdrop-blur-md shadow-xs"
                  >
                    <span>{cName}</span>
                    <span className="rounded-full bg-amber-400/25 px-1.5 py-0.2 font-mono text-[11px] font-bold text-amber-300">
                      {cPrice === 0 ? "Free" : formatINR(cPrice)}
                    </span>
                  </span>
                );
              })}
            </motion.div>
          )}

          {/* ── Primary & Secondary Hero Actions ── */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="mt-6 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3.5"
          >
            {lifecycle.isResultsOut ? (
              <Link
                href={`/leaderboard?competition=${compId}`}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-2xl sm:rounded-full px-7 py-3.5 text-sm font-black text-[var(--on-accent)] shadow-lg transition-transform active:scale-95"
                style={{ background: "var(--grad-brand)" }}
              >
                <Trophy className="size-4" /> View Official Results
              </Link>
            ) : lifecycle.canRegister ? (
              <>
                <a
                  href="#register-action"
                  className="group relative isolate w-full sm:w-auto sm:min-w-[290px] inline-flex items-center justify-center gap-3 overflow-hidden rounded-2xl sm:rounded-full border border-amber-200/65 px-7 py-4 text-base sm:text-[17px] font-black uppercase tracking-wider text-white shadow-[0_12px_36px_-6px_rgba(249,115,22,0.85),0_0_0_1px_rgba(251,191,36,0.4)] transition-all duration-300 hover:scale-[1.02] hover:shadow-[0_16px_44px_-6px_rgba(249,115,22,0.95)] active:scale-[0.98]"
                  style={{ background: "linear-gradient(135deg, #ff8a3d 0%, #ff6a2b 52%, #ea580c 100%)" }}
                >
                  {/* Continuous subtle sheen highlight so the CTA stands out immediately */}
                  <motion.span
                    aria-hidden
                    initial={{ x: "-130%" }}
                    animate={{ x: "230%" }}
                    transition={{ repeat: Infinity, repeatDelay: 2.2, duration: 1.4, ease: "easeInOut" }}
                    className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                  />
                  <span className="relative z-10 grid size-7 place-items-center rounded-full bg-white/20 backdrop-blur-sm ring-1 ring-white/35">
                    <Ticket className="size-4 text-amber-200" />
                  </span>
                  <span className="relative z-10 drop-shadow-sm">Register Now</span>
                  <ArrowDown className="relative z-10 size-4.5 animate-bounce" />
                </a>
                {lifecycle.isLive && (
                  <a
                    href="#contestants-section"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl sm:rounded-full border border-orange-500/45 bg-orange-600/20 px-5 py-3.5 text-sm font-bold text-orange-100 backdrop-blur-md hover:bg-orange-600/35 transition-all active:scale-95"
                  >
                    <Radio className="size-4 text-rose-400 animate-pulse" />
                    <span>{isAudienceVotingOpen(comp, lifecycle) ? "Watch & Vote" : "Watch Live"}</span>
                  </a>
                )}
              </>
            ) : lifecycle.isLive ? (
              <a
                href="#contestants-section"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 rounded-2xl sm:rounded-full px-7 py-3.5 text-sm font-black text-white bg-[#ff6a2b] hover:bg-[#ea580c] shadow-lg transition-all active:scale-95"
              >
                <Radio className="size-4 animate-pulse" />
                <span>{isAudienceVotingOpen(comp, lifecycle) ? "Watch & Score Live" : "Watch Live Scores"}</span>
                <ArrowDown className="size-4" />
              </a>
            ) : (
              <a
                href="#contestants-section"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl sm:rounded-full px-7 py-3.5 text-sm font-black text-[var(--on-accent)] shadow-lg transition-transform active:scale-95"
                style={{ background: "var(--grad-brand)" }}
              >
                <span>View Contestants</span>
                <ArrowDown className="size-4" />
              </a>
            )}

            <Link
              href={`/leaderboard?competition=${compId}`}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl sm:rounded-full border border-white/25 bg-black/60 px-5 py-3 text-xs sm:text-sm font-semibold text-white backdrop-blur-md transition-colors hover:bg-black/80"
            >
              <span>View Leaderboard</span>
              <ChevronRight className="size-4" />
            </Link>
          </motion.div>
        </div>
      </motion.div>

      {/* ── Ultra Pro & Premium Competition Share Modal ── */}
      <ShareCompetitionModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        comp={comp}
      />
    </section>
  );
}
