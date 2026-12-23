"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, Trophy, Calendar, ArrowRight, Sparkles, Share2 } from "lucide-react";
import { Reveal, StaggerGroup, StaggerItem } from "@/components/motion/Reveal";
import { SectionLabel } from "@/components/ui/Primitives";
import { imageFor, formatEventDate, truncate, formatINR } from "@/lib/utils";
import { getCompetitionLifecycle, isAudienceVotingOpen } from "@/lib/competition-lifecycle";
import LinkPending from "@/components/ui/LinkPending";
import ShareCompetitionModal from "@/components/events/ShareCompetitionModal";

type Comp = {
  _id?: string; id?: string;
  title?: string; name?: string;
  description?: string; prize?: string;
  category?: string;
  categories?: any[];
  participation_fee?: number; fee?: number;
  image_url?: string;
  start_date?: string; end_date?: string;
  registration_start_date?: string; registration_deadline?: string;
  submission_deadline?: string;
  start_time?: string; time?: string;
  is_published?: boolean; status?: string;
  voting_status?: "OPEN" | "CLOSED";
  judging_status?: "OPEN" | "CLOSED";
  result_status?: "PENDING" | "APPROVED" | "PUBLISHED";
  results_published?: boolean;
  audience_voting_enabled?: boolean;
};

const cid = (c: Comp) => c._id || c.id || "";

export default function CompetitionsListing({ items }: { items: Comp[] }) {
  const [q, setQ] = useState("");
  const [shareComp, setShareComp] = useState<Comp | null>(null);
  const list = useMemo(
    () => items.filter((c) => !q || (c.title || c.name || "").toLowerCase().includes(q.toLowerCase())),
    [items, q]
  );

  return (
    <section className="container-x relative pb-24 pt-3 sm:pt-4 md:pt-6">
      <Reveal>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <SectionLabel>Compete &amp; win</SectionLabel>
            <h2 className="mt-2 font-display text-[clamp(1.8rem,4.5vw,3rem)] font-bold leading-[0.95]">Open Competitions</h2>
          </div>
          <div className="relative w-full max-w-[280px]">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--fg-subtle)]" aria-hidden />
            <input
              value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search competitions"
              className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] py-2.5 pl-10 pr-4 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            />
          </div>
        </div>
      </Reveal>

      {list.length === 0 ? (
        <Reveal>
          <div className="mt-10 grid place-items-center rounded-[var(--radius-xl)] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-20 text-center">
            <span className="grid size-16 place-items-center rounded-full bg-[var(--surface-2)]"><Trophy className="size-7 text-[var(--fg-subtle)]" aria-hidden /></span>
            <p className="mt-5 font-display text-xl font-bold">No competitions yet</p>
            <p className="mt-1.5 max-w-sm text-[13.5px] text-[var(--fg-muted)]">New contests and talent shows will appear here. Check back soon.</p>
          </div>
        </Reveal>
      ) : (
        <StaggerGroup className="mt-9 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((c, i) => {
            const lifecycle = getCompetitionLifecycle(c);
            const isResults = lifecycle.isResultsOut;
            const canVote = isAudienceVotingOpen(c, lifecycle);
            const targetUrl = isResults ? `/leaderboard?competition=${cid(c)}` : `/competitions/${cid(c)}`;

            return (
              <StaggerItem key={cid(c) || i}>
                <div className="group relative flex h-full flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] transition-all duration-300 hover:-translate-y-1 hover:border-[var(--border-strong)] hover:shadow-[0_20px_45px_-18px_rgba(0,0,0,0.5)]">
                  {/* Full Card 1-Click Instant Navigation Link */}
                  <Link
                    href={targetUrl}
                    prefetch={true}
                    className="absolute inset-0 z-10 cursor-pointer"
                    aria-label={c.title || c.name || "Competition Details"}
                  >
                    <LinkPending />
                  </Link>

                  {/* Thumbnail & Media */}
                  <div className="relative aspect-[16/10] overflow-hidden bg-black/40">
                    <img
                      src={imageFor(c.image_url, i)}
                      alt=""
                      className="size-full object-cover transition-transform duration-[1.1s] group-hover:scale-105"
                    />
                    <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent pointer-events-none" aria-hidden />
                    
                    {/* Top-left Badges */}
                    <div className="absolute left-3 top-3 flex flex-wrap gap-1.5 z-0 pointer-events-none">
                      {lifecycle.isResultsOut ? (
                        <span className="rounded-full bg-emerald-500/90 px-3 py-1 text-[10.5px] font-bold uppercase tracking-wider text-black shadow-md backdrop-blur-md">
                          Results Out
                        </span>
                      ) : lifecycle.isLive ? (
                        <>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600/95 px-3 py-1 text-[10.5px] font-bold uppercase tracking-wider text-white shadow-md backdrop-blur-md animate-pulse">
                            <span className="size-2 rounded-full bg-white animate-ping" />
                            Live Now
                          </span>
                          {lifecycle.canRegister && (
                            <span
                              className="rounded-full px-3 py-1 text-[10.5px] font-bold uppercase tracking-wider backdrop-blur-md"
                              style={{ background: "color-mix(in srgb, var(--success) 26%, rgba(0,0,0,0.65))", color: "#6ee7b7" }}
                            >
                              Reg Open
                            </span>
                          )}
                        </>
                      ) : lifecycle.isRegistrationOpen ? (
                        <span
                          className="rounded-full px-3 py-1 text-[10.5px] font-bold uppercase tracking-wider backdrop-blur-md"
                          style={{ background: "color-mix(in srgb, var(--success) 22%, transparent)", color: "var(--success)" }}
                        >
                          Registration Open
                        </span>
                      ) : lifecycle.isRegClosed && !lifecycle.isEnded ? (
                        <span className="rounded-full bg-amber-500/90 px-3 py-1 text-[10.5px] font-bold uppercase tracking-wider text-black shadow-md backdrop-blur-md">
                          Starts Soon
                        </span>
                      ) : lifecycle.isRegUpcoming ? (
                        <span className="rounded-full bg-sky-500/90 px-3 py-1 text-[10.5px] font-bold uppercase tracking-wider text-white shadow-md backdrop-blur-md">
                          Reg Opens Soon
                        </span>
                      ) : (
                        <span className="rounded-full bg-black/60 px-3 py-1 text-[10.5px] font-bold uppercase tracking-wider text-white/80 backdrop-blur-md">
                          Closed
                        </span>
                      )}
                    </div>

                    {c.prize && (
                      <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold text-[var(--on-accent)] z-0 pointer-events-none" style={{ background: "var(--grad-brand)" }}>
                        <Trophy className="size-3" aria-hidden /> {c.prize}
                      </span>
                    )}

                    {/* Share — sits above the full-card link so it never navigates */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setShareComp(c);
                      }}
                      aria-label={`Share ${c.title || c.name || "this competition"}`}
                      title="Share this competition"
                      className="absolute bottom-3 right-3 z-20 flex size-11 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-black/75 text-white shadow-lg backdrop-blur-md transition-all hover:border-amber-400 hover:bg-amber-400 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 active:scale-90"
                    >
                      <Share2 className="size-4" aria-hidden />
                    </button>
                  </div>

                  {/* Body Content */}
                  <div className="flex flex-1 flex-col p-5 pointer-events-none">
                    <h3 className="font-display text-[1.25rem] font-bold leading-tight text-[var(--fg)] group-hover:text-amber-700 dark:group-hover:text-amber-400 transition-colors line-clamp-2">
                      {c.title || c.name || "Competition"}
                    </h3>
                    {c.description && (
                      <p className="mt-2 text-[13px] leading-relaxed text-[var(--fg-muted)] line-clamp-2">
                        {truncate(c.description, 96)}
                      </p>
                    )}

                    {Array.isArray(c.categories) && c.categories.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        {c.categories.slice(0, 3).map((cat: any, cIdx: number) => {
                          const catName = typeof cat === "string" ? cat : cat?.name;
                          const catPrice = cat?.price !== undefined && cat?.price !== null && !isNaN(Number(cat.price))
                            ? Number(cat.price)
                            : (c.participation_fee ?? c.fee ?? 0);
                          return (
                            <span
                              key={cIdx}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-600/35 bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300"
                            >
                              <span>{catName}</span>
                              <span className="font-mono font-bold text-amber-950 dark:text-amber-200">
                                {catPrice === 0 ? "Free" : `₹${catPrice}`}
                              </span>
                            </span>
                          );
                        })}
                        {c.categories.length > 3 && (
                          <span className="text-[10px] text-[var(--fg-muted)] font-medium">
                            +{c.categories.length - 3} more
                          </span>
                        )}
                      </div>
                    )}

                    {/* Footer Info & Grand Eye-Catching Button */}
                    <div className="mt-auto flex flex-col gap-3 pt-5 border-t border-[var(--border)]">
                      <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--fg-subtle)] font-medium">
                        <Calendar className="size-3.5 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden />{" "}
                        <span className="truncate">
                          {lifecycle.isLive && lifecycle.canRegister
                            ? "Live right now • Open reg"
                            : lifecycle.isLive
                            ? "Live right now"
                            : lifecycle.isRegistrationOpen && c.registration_deadline
                            ? `Closes ${formatEventDate(c.registration_deadline)}`
                            : lifecycle.isRegistrationOpen && !c.registration_deadline
                            ? (c.start_date ? `Starts ${formatEventDate(c.start_date)} • Open reg` : "Open registration")
                            : lifecycle.isRegClosed && c.start_date
                            ? `Starts ${formatEventDate(c.start_date)}`
                            : lifecycle.isRegUpcoming && c.registration_start_date
                            ? `Reg opens ${formatEventDate(c.registration_start_date)}`
                            : c.start_date
                            ? `Starts ${formatEventDate(c.start_date)}`
                            : c.registration_deadline
                            ? formatEventDate(c.registration_deadline)
                            : "Open entry"}
                        </span>
                      </span>

                      {/* Grand Eye-Catching Blinking / Pulsing Action Button */}
                      {lifecycle.isResultsOut ? (
                        <span className="cta-beacon cta-beacon--emerald">
                          <Trophy className="size-5" aria-hidden />
                          View Results
                          <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" aria-hidden />
                        </span>
                      ) : lifecycle.canRegister ? (
                        <span className="cta-beacon cta-beacon--gold">
                          <Sparkles className="size-5 fill-slate-950 text-slate-950" aria-hidden />
                          Register Now
                          <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" aria-hidden />
                        </span>
                      ) : lifecycle.isLive ? (
                        <span className="cta-beacon cta-beacon--rose">
                          <span className="size-2.5 rounded-full bg-white animate-ping" aria-hidden />
                          {canVote ? "Watch & Vote" : "Watch Live"}
                          <ArrowRight className="size-5 transition-transform group-hover:translate-x-1" aria-hidden />
                        </span>
                      ) : (
                        <span className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-white/5 px-4 py-3 text-[13px] font-semibold text-[var(--fg-muted)] transition-all duration-300 group-hover:border-amber-400/50 group-hover:text-[var(--fg)]">
                          Details
                          <ArrowRight className="size-4" aria-hidden />
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </StaggerItem>
            );
          })}
        </StaggerGroup>
      )}

      <ShareCompetitionModal
        isOpen={!!shareComp}
        onClose={() => setShareComp(null)}
        comp={shareComp}
      />
    </section>
  );
}
