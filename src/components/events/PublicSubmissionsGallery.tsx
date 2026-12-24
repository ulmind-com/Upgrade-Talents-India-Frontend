"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Clock,
  ExternalLink,
  Film,
  Heart,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Music,
  Radio,
  Search,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import { Reveal } from "@/components/motion/Reveal";
import { SectionLabel } from "@/components/ui/Primitives";
import VerifiedBadge from "@/components/ui/VerifiedBadge";
import { publicApi } from "@/lib/api";
import { cn, imageFor } from "@/lib/utils";

const VIDEO_EXT_RE = /\.(mp4|mov|avi|mkv|webm|m4v|mpeg|mpg|mpe|mpv|m2v|mpeg4|qt|flv|wmv|ts|mts|m2ts|vob|ogv|ogm|3gp|3gpp|3g2|rmvb|rm|asf|divx|f4v|mxf)(\?|$)/i;
const TRANSCODE_VIDEO_EXT_RE = /\.(avi|mkv|wmv|flv|vob|3gp|3gpp|3g2|ts|mts|m2ts)(\?|$)/i;
const AUDIO_EXT_RE = /\.(mp3|wav|wave|aac|ogg|oga|m4a|m4b|m4r|flac|opus|amr|awb|wma|aiff|aif|caf|weba|mka|mpga|mp2|mid|midi)(\?|$)/i;
const BROWSER_IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|avif|svg|ico)(\?|$)/i;
const IMAGE_EXT_RE = /\.(jpe?g|png|webp|avif|gif|heic|heif|dng|cr2|cr3|nef|nrw|arw|srf|sr2|raf|orf|rw2|pef|svg|ai|eps|pdf|fig|psd|psb|xcf|kra|afphoto|afdesign|tiff?|bmp|ico|icns|tga|targa|exr|hdr|jxl|wbmp)(\?|$)/i;
const PDF_EXT_RE = /\.pdf(\?|$)/i;

export function getPlayableVideoUrl(url: string): string {
  if (!url) return url;
  if (
    url.includes("res.cloudinary.com/") &&
    url.includes("/video/upload/") &&
    !url.includes("/f_mp4") &&
    TRANSCODE_VIDEO_EXT_RE.test(url)
  ) {
    return url.replace("/video/upload/", "/video/upload/f_mp4,vc_auto,q_auto/");
  }
  return url;
}

export function getYouTubeEmbedUrl(url?: string | null): string | null {
  if (!url) return null;
  const m = url.match(/^.*(youtu\.be\/|v\/|u\/\w\/|embed\/|shorts\/|watch\?v=|&v=)([^#&?]{11}).*/);
  return m ? `https://www.youtube.com/embed/${m[2]}` : null;
}

export function classifyEntryMedia(entry: any): {
  kind: "image" | "video" | "youtube" | "audio" | "file";
  url: string;
  playableUrl: string;
} {
  const candidates: string[] = [];
  const pushUrl = (v: unknown) => {
    if (typeof v === "string" && v.trim().startsWith("http")) {
      const clean = v.trim();
      if (!candidates.includes(clean)) candidates.push(clean);
    }
  };

  if (Array.isArray(entry?.image_urls)) entry.image_urls.forEach(pushUrl);
  if (entry?.files && typeof entry.files === "object" && !Array.isArray(entry.files)) {
    Object.values(entry.files).forEach(pushUrl);
  }
  pushUrl(entry?.video_url);
  pushUrl(entry?.audio_url);
  pushUrl(entry?.primary_image_url);
  pushUrl(entry?.artwork_url);
  pushUrl(entry?.image_url);
  pushUrl(entry?.submission_url);
  pushUrl(entry?.media_url);

  const primary = candidates[0] || "";
  const explicitBackendType = String(entry?.media_type || "").toLowerCase();
  const explicitYtUrl = typeof entry?.youtube_url === "string" && entry.youtube_url.trim() ? entry.youtube_url.trim() : "";

  if (explicitBackendType === "youtube" && explicitYtUrl) {
    const yt = getYouTubeEmbedUrl(explicitYtUrl);
    if (yt) return { kind: "youtube", url: explicitYtUrl, playableUrl: yt };
  }
  if (explicitBackendType === "audio" && typeof entry?.audio_url === "string" && entry.audio_url.trim()) {
    return { kind: "audio", url: entry.audio_url.trim(), playableUrl: entry.audio_url.trim() };
  }
  if (explicitBackendType === "video" && typeof entry?.video_url === "string" && entry.video_url.trim()) {
    const vUrl = entry.video_url.trim();
    const yt = getYouTubeEmbedUrl(vUrl);
    if (yt) return { kind: "youtube", url: vUrl, playableUrl: yt };
    return { kind: "video", url: vUrl, playableUrl: getPlayableVideoUrl(vUrl) };
  }
  if (explicitBackendType === "image" && (entry?.image_url || entry?.artwork_url || entry?.primary_image_url)) {
    const iUrl = String(entry.image_url || entry.artwork_url || entry.primary_image_url).trim();
    if (iUrl) return { kind: "image", url: iUrl, playableUrl: iUrl };
  }

  const explicitVideo =
    (typeof entry?.video_url === "string" && entry.video_url.trim()) ||
    candidates.find(
      (u) =>
        VIDEO_EXT_RE.test(u) ||
        Boolean(getYouTubeEmbedUrl(u)) ||
        (u.includes("res.cloudinary.com/") && u.includes("/video/upload/") && !AUDIO_EXT_RE.test(u))
    );

  if (explicitVideo) {
    const yt = getYouTubeEmbedUrl(explicitVideo);
    if (yt) return { kind: "youtube", url: explicitVideo, playableUrl: yt };
    return { kind: "video", url: explicitVideo, playableUrl: getPlayableVideoUrl(explicitVideo) };
  }

  const imageCandidate = candidates.find(
    (u) =>
      IMAGE_EXT_RE.test(u) ||
      (u.includes("res.cloudinary.com/") &&
        u.includes("/image/upload/") &&
        !AUDIO_EXT_RE.test(u) &&
        !VIDEO_EXT_RE.test(u))
  );
  if (imageCandidate) {
    return { kind: "image", url: imageCandidate, playableUrl: imageCandidate };
  }

  const audioCandidate =
    (typeof entry?.audio_url === "string" && entry.audio_url.trim()) ||
    candidates.find((u) => AUDIO_EXT_RE.test(u) || u.includes("/audio/"));
  if (audioCandidate) {
    return { kind: "audio", url: audioCandidate, playableUrl: audioCandidate };
  }

  const ytPrimary = getYouTubeEmbedUrl(primary);
  if (ytPrimary) {
    return { kind: "youtube", url: primary, playableUrl: ytPrimary };
  }

  return { kind: "file", url: primary, playableUrl: primary };
}

type VoteActionResult =
  | boolean
  | { ok: boolean; action?: "voted" | "unvoted"; audience_votes?: number };

type Props = {
  compId: string;
  comp: any;
  user: any;
  isParticipant: boolean;
  isVotingOpen: boolean;
  hideLiveVotes?: boolean;
  activeRound?: number;
  onRoundChange?: (roundNumber: number) => void;
  votedSet: Set<string>;
  votingId: string | null;
  onVote: (targetId: string, roundNumber?: number) => Promise<VoteActionResult>;
  refreshKey?: number;
};

export default function PublicSubmissionsGallery({
  compId,
  comp,
  user,
  isParticipant,
  isVotingOpen,
  hideLiveVotes = false,
  activeRound,
  onRoundChange,
  votedSet,
  votingId,
  onVote,
  refreshKey = 0,
}: Props) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [galleryData, setGalleryData] = useState<any | null>(null);
  const [selectedRound, setSelectedRound] = useState<number | undefined>(
    activeRound ?? (typeof comp?.current_round === "number" ? comp.current_round : undefined)
  );
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [sortBy, setSortBy] = useState<"votes" | "recent" | "name">(hideLiveVotes ? "recent" : "votes");
  const [search, setSearch] = useState("");
  const [lightbox, setLightbox] = useState<{ url: string; title: string; author: string; category?: string } | null>(null);
  const [voteStateOverride, setVoteStateOverride] = useState<Record<string, boolean>>({});
  const galleryCacheRef = useRef<Map<string, any>>(new Map());
  const galleryReqIdRef = useRef(0);
  const prevRefreshKeyRef = useRef(refreshKey);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (activeRound != null && activeRound > 0) {
      setSelectedRound((prev) => {
        if (prev === activeRound) return prev;
        setSelectedCategory("ALL");
        return activeRound;
      });
    }
  }, [activeRound]);

  useEffect(() => {
    setVoteStateOverride({});
  }, [user?.email, compId, refreshKey, selectedRound]);

  useEffect(() => {
    if (hideLiveVotes && sortBy === "votes") {
      setSortBy("recent");
    }
  }, [hideLiveVotes, sortBy]);

  const loadGallery = useCallback(async () => {
    if (!compId) return;
    const effectiveSort = hideLiveVotes && sortBy === "votes" ? "recent" : sortBy;
    const cacheKey = `${compId}#r${selectedRound ?? "curr"}#s${effectiveSort}#u${user?.email || "anon"}`;
    const isRefreshBump = prevRefreshKeyRef.current !== refreshKey;
    prevRefreshKeyRef.current = refreshKey;

    const cached = !isRefreshBump ? galleryCacheRef.current.get(cacheKey) : undefined;
    if (cached) {
      setGalleryData(cached);
      setLoading(false);
    } else {
      setGalleryData((prev: any) => {
        if (isRefreshBump && prev) return prev;
        if (selectedRound != null && prev?.round_number != null && Number(prev.round_number) !== Number(selectedRound)) {
          return null;
        }
        return prev;
      });
      if (!isRefreshBump) setLoading(true);
    }

    const rid = ++galleryReqIdRef.current;
    try {
      const res = await publicApi.submissionsGallery(compId, {
        sort_by: effectiveSort,
        round_number: selectedRound,
        limit: 200,
        auth: Boolean(user),
      });
      if (rid !== galleryReqIdRef.current) return;
      galleryCacheRef.current.set(cacheKey, res);
      if (typeof res?.round_number === "number") {
        const resolvedKey = `${compId}#r${res.round_number}#s${effectiveSort}#u${user?.email || "anon"}`;
        galleryCacheRef.current.set(resolvedKey, res);
      }
      setGalleryData(res);
      if (selectedRound == null && typeof res?.round_number === "number") {
        setSelectedRound(res.round_number);
      }
    } catch {
      // Ignore if competition unpublished or offline
    } finally {
      if (rid === galleryReqIdRef.current) setLoading(false);
    }
  }, [compId, sortBy, user, hideLiveVotes, selectedRound, refreshKey]);

  useEffect(() => {
    loadGallery();
  }, [loadGallery]);

  const submissions: any[] = useMemo(() => {
    const raw = galleryData?.submissions ?? galleryData?.entries ?? galleryData?.contestants ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [galleryData]);

  const expectsVisualGallery = Boolean(
    comp?.submissions_published ||
      comp?.gallery_published ||
      comp?.public_voting_gallery_enabled ||
      comp?.allow_image_upload ||
      comp?.allow_video_upload ||
      (Array.isArray(comp?.submission_formats) &&
        comp.submission_formats.some((x: string) => x === "IMAGE" || x === "VIDEO_UPLOAD")) ||
      (Array.isArray(comp?.dynamic_submission_fields) &&
        comp.dynamic_submission_fields.some(
          (f: any) => String(f?.type || "").toUpperCase() === "IMAGE"
        ))
  );

  const isGalleryPublished = Boolean(galleryData?.submissions_published || galleryData?.can_view_gallery);

  const categories = useMemo(() => {
    const set = new Set<string>();
    if (Array.isArray(comp?.categories)) {
      comp.categories.forEach((c: any) => {
        const name = typeof c === "string" ? c : c?.name;
        if (name && String(name).trim()) set.add(String(name).trim());
      });
    }
    submissions.forEach((s) => {
      if (s?.category && String(s.category).trim()) set.add(String(s.category).trim());
    });
    return Array.from(set);
  }, [comp?.categories, submissions]);

  const filteredSubmissions = useMemo(() => {
    let list = submissions;
    if (selectedCategory !== "ALL") {
      const clean = selectedCategory.trim().toLowerCase();
      list = list.filter((s) => String(s?.category || "General").trim().toLowerCase() === clean);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((s) => {
        const hay = `${s?.user_name || s?.name || ""} ${s?.title || ""} ${s?.description || ""} ${s?.category || ""}`.toLowerCase();
        return hay.includes(q);
      });
    }
    return list;
  }, [submissions, selectedCategory, search]);

  const backendRounds: any[] = Array.isArray(galleryData?.rounds) ? galleryData.rounds : [];
  const backendCurrentRound = Number(galleryData?.current_round ?? comp?.current_round ?? 1);
  const effectiveRound = Number(selectedRound ?? galleryData?.round_number ?? backendCurrentRound);
  const isMultiRoundGallery = backendRounds.length > 1 || Number(galleryData?.total_rounds ?? 1) > 1;
  const isViewingPastRound = isMultiRoundGallery && effectiveRound < backendCurrentRound;

  const canVoteEffective = Boolean(
    isVotingOpen &&
      !isViewingPastRound &&
      (galleryData
        ? galleryData.can_vote !== false &&
          String(galleryData.voting_status || "").toUpperCase() !== "ENDED" &&
          String(galleryData.voting_status || "").toUpperCase() !== "CLOSED"
        : true)
  );
  const votingStatusLabel = String(galleryData?.voting_status || comp?.voting_status || "").toUpperCase();
  const votingEndsAt = galleryData?.voting_ends_at || comp?.voting_ends_at || null;
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    if (!votingEndsAt || !canVoteEffective) return;
    const t = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(t);
  }, [votingEndsAt, canVoteEffective]);
  const votingCountdownText = useMemo(() => {
    if (!votingEndsAt) return null;
    const endMs = new Date(votingEndsAt).getTime();
    if (!Number.isFinite(endMs)) return null;
    const diff = endMs - nowMs;
    if (diff <= 0) return "Voting Ended";
    const totalMins = Math.floor(diff / 60000);
    const days = Math.floor(totalMins / (60 * 24));
    const hrs = Math.floor((totalMins % (60 * 24)) / 60);
    const mins = totalMins % 60;
    if (days > 0) return `${days}d ${hrs}h left to vote`;
    if (hrs > 0) return `${hrs}h ${mins}m left to vote`;
    return `${Math.max(1, mins)}m left to vote`;
  }, [votingEndsAt, nowMs]);

  // If this competition has no published submissions AND does not expect a gallery, keep hidden
  if (!loading && !isGalleryPublished && submissions.length === 0 && !expectsVisualGallery) {
    return null;
  }

  return (
    <div id="submissions-gallery" className="scroll-mt-28">
      <Reveal className="mt-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <SectionLabel>Submitted Entries &amp; Public Voting</SectionLabel>
            {isGalleryPublished && canVoteEffective ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/20 px-2.5 py-0.5 text-[10px] font-bold text-orange-700 dark:text-orange-300">
                <Radio className="size-2.5 animate-pulse" /> Gallery Voting Open
              </span>
            ) : isGalleryPublished && votingStatusLabel === "ENDED" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                <Clock className="size-2.5" /> Voting Ended
              </span>
            ) : isGalleryPublished ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                <Sparkles className="size-2.5" /> Published Gallery
              </span>
            ) : null}
            {votingCountdownText && canVoteEffective && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                <Clock className="size-2.5" /> {votingCountdownText}
              </span>
            )}
          </div>

          {!hideLiveVotes && typeof galleryData?.total_votes === "number" && galleryData.total_votes > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/30 bg-orange-500/10 px-3 py-1 text-[11px] font-bold text-orange-700 dark:text-orange-300">
              <Heart className="size-3 fill-[#ff6a2b] text-[#ff6a2b]" />
              {new Intl.NumberFormat("en-IN").format(galleryData.total_votes)} Total Votes
            </span>
          )}
        </div>

        {isMultiRoundGallery && backendRounds.length > 1 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {backendRounds.map((r: any) => {
              const rNum = Number(r.round_number);
              const isSelected = rNum === effectiveRound;
              const isLive = rNum === backendCurrentRound;
              return (
                <button
                  key={rNum}
                  type="button"
                  onClick={() => {
                    if (rNum === effectiveRound) return;
                    const effectiveSort = hideLiveVotes && sortBy === "votes" ? "recent" : sortBy;
                    const targetCacheKey = `${compId}#r${rNum}#s${effectiveSort}#u${user?.email || "anon"}`;
                    const hit = galleryCacheRef.current.get(targetCacheKey);
                    if (hit) {
                      setGalleryData(hit);
                      setLoading(false);
                    } else {
                      setGalleryData((prev: any) =>
                        prev
                          ? {
                              ...prev,
                              round_number: rNum,
                              submissions: [],
                              entries: [],
                              contestants: [],
                              total_submissions: 0,
                              total_votes: 0,
                              message: undefined,
                            }
                          : null
                      );
                      setLoading(true);
                    }
                    setSelectedRound(rNum);
                    setSelectedCategory("ALL");
                    onRoundChange?.(rNum);
                  }}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-all",
                    isSelected
                      ? "border-[#ff6a2b] bg-[#ff6a2b] text-white shadow-sm"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)] hover:border-[#ff6a2b]/50 hover:text-[var(--fg)]"
                  )}
                >
                  <span>{r.name || `Round ${rNum}`}</span>
                  {isLive && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase",
                        isSelected ? "bg-black/25 text-white" : "bg-[#ff6a2b]/15 text-[#ff6a2b]"
                      )}
                    >
                      Active
                    </span>
                  )}
                  {rNum < backendCurrentRound && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase",
                        isSelected ? "bg-black/25 text-white/90" : "bg-[var(--surface-2)] text-[var(--fg-subtle)]"
                      )}
                    >
                      Completed
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {loading ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="skeleton h-64 rounded-2xl" />
            <div className="skeleton h-64 rounded-2xl" />
          </div>
        ) : !isGalleryPublished && submissions.length === 0 ? (
          <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-2)]/50 p-7 text-center">
            <div className="mb-2.5 grid size-11 place-items-center rounded-2xl bg-[var(--surface)] text-[#ff6a2b] shadow-xs">
              <Clock className="size-5" />
            </div>
            <p className="text-sm font-bold text-[var(--fg)]">Entries Awaiting Admin Publish</p>
            <p className="mt-1 max-w-md text-xs text-[var(--fg-muted)]">
              Competitors are submitting their entries. Once the admin reviews and publishes the submissions gallery, everyone will be able to view all entries and vote here.
            </p>
          </div>
        ) : submissions.length === 0 ? (
          <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-2)]/40 p-7 text-center">
            <ImageIcon className="mb-2 size-6 text-[var(--fg-subtle)]" />
            <p className="text-sm font-semibold text-[var(--fg)]">
              {isMultiRoundGallery && effectiveRound > 1
                ? `Round ${effectiveRound} — Awaiting Qualified Contestants' Entries`
                : "Gallery is open — waiting for first submissions"}
            </p>
            <p className="mt-1 text-xs text-[var(--fg-muted)] max-w-md">
              {galleryData?.message ||
                (isMultiRoundGallery && effectiveRound > 1
                  ? `Only contestants qualified for Round ${effectiveRound} can upload fresh entries here. Round ${effectiveRound - 1} photos are kept in the Round ${effectiveRound - 1} tab.`
                  : "Published artworks and performance entries will appear right here as contestants upload.")}
            </p>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-4">
            {/* Filter & Sort Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategory("ALL")}
                  className={cn(
                    "cursor-pointer rounded-full px-3 py-1 text-[11.5px] font-bold transition-all",
                    selectedCategory === "ALL"
                      ? "bg-[var(--accent)] text-white shadow-xs"
                      : "border border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                  )}
                >
                  All ({submissions.length})
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={cn(
                      "cursor-pointer rounded-full px-3 py-1 text-[11.5px] font-bold transition-all",
                      selectedCategory === cat
                        ? "bg-[var(--accent)] text-white shadow-xs"
                        : "border border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-44 sm:w-52">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--fg-subtle)]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search artist or title…"
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] py-1.5 pl-8 pr-2.5 text-xs text-[var(--fg)] outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  aria-label="Sort submissions"
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-semibold text-[var(--fg)] outline-none focus:border-[var(--accent)]"
                >
                  {!hideLiveVotes && <option value="votes">Most Voted</option>}
                  <option value="recent">Most Recent</option>
                  <option value="name">By Name</option>
                </select>
              </div>
            </div>

            {/* Submissions Grid */}
            {filteredSubmissions.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-xs text-[var(--fg-muted)]">
                No entries match your search or category filter.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {filteredSubmissions.map((entry, idx) => {
                  const subId = String(entry.submission_id || entry._id || "");
                  const pid = String(entry.participant_id || subId || "");
                  const media = classifyEntryMedia(entry);
                  const authorName = entry.user_name || entry.name || "Contestant";
                  const uEm = (user?.email || "").toLowerCase().trim();
                  const isSelf = Boolean(
                    uEm && (pid.toLowerCase() === uEm || String(entry.user_email || "").toLowerCase().trim() === uEm)
                  );
                  const overrideVoted =
                    subId && subId in voteStateOverride
                      ? voteStateOverride[subId]
                      : pid && pid in voteStateOverride
                      ? voteStateOverride[pid]
                      : undefined;
                  const hasVotedHere =
                    overrideVoted !== undefined
                      ? overrideVoted
                      : Boolean(
                          entry.has_voted ||
                            votedSet.has(subId) ||
                            votedSet.has(pid) ||
                            votedSet.has(subId.toLowerCase()) ||
                            votedSet.has(pid.toLowerCase())
                        );
                  const canUnvoteHere = Boolean(
                    hasVotedHere &&
                      !entry.is_paid_vote &&
                      entry.can_unvote !== false &&
                      galleryData?.can_unvote !== false
                  );
                  const isBusyHere = votingId === subId || votingId === pid;
                  const voteCount = Number(entry.audience_votes ?? 0);

                  return (
                    <article
                      key={subId || pid || idx}
                      className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-sm transition-all hover:border-[var(--border-strong)] hover:shadow-md"
                    >
                      {/* Media Stage */}
                      <div className="relative bg-black/90 border-b border-[var(--border)]">
                        {entry?.media_deleted ? (
                          <div className="flex aspect-[4/3] items-center justify-center bg-slate-950/90 p-5 text-center text-xs text-white/60">
                            <span>Media archived after voting</span>
                          </div>
                        ) : media.kind === "image" && media.url ? (
                          PDF_EXT_RE.test(media.url) ? (
                            <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2.5 bg-slate-950 p-4 text-center">
                              <span className="rounded-lg border border-orange-400/35 bg-orange-500/20 px-2.5 py-1 text-[10px] font-black uppercase text-orange-200">
                                PDF Artwork
                              </span>
                              <a
                                href={media.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20"
                              >
                                <ExternalLink className="size-3.5" /> View Artwork PDF
                              </a>
                            </div>
                          ) : BROWSER_IMAGE_EXT_RE.test(media.url) || (media.url.includes("res.cloudinary.com/") && media.url.includes("/image/upload/")) ? (
                            <div className="group relative aspect-[4/3] w-full overflow-hidden bg-slate-950">
                              <img
                                src={media.url}
                                alt={entry.title || authorName}
                                loading="eager"
                                referrerPolicy="no-referrer"
                                className="size-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setLightbox({
                                    url: media.url,
                                    title: entry.title || `Entry by ${authorName}`,
                                    author: authorName,
                                    category: entry.category,
                                  })
                                }
                                aria-label="Inspect artwork fullscreen"
                                className="cursor-pointer absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg bg-black/75 border border-white/15 px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-black transition-colors"
                              >
                                <Maximize2 className="size-3" /> Zoom
                              </button>
                            </div>
                          ) : (
                            <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2.5 bg-slate-950 p-4 text-center">
                              <span className="rounded-lg border border-orange-400/30 bg-orange-500/20 px-2.5 py-1 text-[10px] font-black uppercase text-orange-200">
                                {(media.url.split("?")[0].split(".").pop() || "ART").toUpperCase()} File
                              </span>
                              <a
                                href={media.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20"
                              >
                                <ExternalLink className="size-3.5" /> Open / Download Artwork
                              </a>
                            </div>
                          )
                        ) : media.kind === "video" && media.playableUrl ? (
                          <div className="aspect-video w-full bg-black">
                            <video
                              controls
                              playsInline
                              preload="metadata"
                              src={media.playableUrl}
                              className="size-full object-contain"
                            />
                          </div>
                        ) : media.kind === "youtube" && media.playableUrl ? (
                          <div className="aspect-video w-full bg-black">
                            <iframe
                              src={media.playableUrl}
                              title={entry.title || authorName}
                              className="size-full"
                              allowFullScreen
                            />
                          </div>
                        ) : media.kind === "audio" && media.url ? (
                          <div className="flex aspect-[16/9] flex-col items-center justify-center gap-3 bg-gradient-to-br from-neutral-900 via-black to-orange-950/50 p-5">
                            <div className="grid size-11 place-items-center rounded-2xl bg-orange-500/20 text-orange-300 border border-orange-400/30">
                              <Music className="size-5" />
                            </div>
                            <audio controls preload="metadata" src={media.url} className="w-full max-w-xs h-9" />
                          </div>
                        ) : (
                          <div className="flex aspect-video items-center justify-center p-4 text-xs text-white/70">
                            {media.url ? (
                              <a
                                href={media.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 font-bold text-white hover:bg-white/20"
                              >
                                <ExternalLink className="size-3.5" /> View Submission
                              </a>
                            ) : (
                              <span>Submitted Entry</span>
                            )}
                          </div>
                        )}

                        {/* Rank & Category Pill */}
                        <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-1.5">
                          {!hideLiveVotes && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-black/75 border border-white/15 px-2.5 py-0.5 text-[10.5px] font-black text-amber-300">
                              {entry.rank && entry.rank <= 3 && <Trophy className="size-2.5 text-amber-400" />}
                              #{entry.rank ?? idx + 1}
                            </span>
                          )}
                          {entry.category && (
                            <span className="rounded-full bg-black/75 border border-white/15 px-2.5 py-0.5 text-[10px] font-bold text-white/90">
                              {entry.category}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Footer: Creator Info + Vote CTA */}
                      <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                        <div>
                          {entry.title && (
                            <h3 className="text-[13.5px] font-bold text-[var(--fg)] leading-snug line-clamp-1">
                              {entry.title}
                            </h3>
                          )}
                          {entry.description && (
                            <p className="mt-1 text-[11.5px] text-[var(--fg-muted)] line-clamp-2">
                              {entry.description}
                            </p>
                          )}

                          <div className="mt-2.5 flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <img
                                src={imageFor(entry.profile_photo, idx)}
                                alt={authorName}
                                className="size-8 shrink-0 rounded-full object-cover border border-[var(--border)]"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-[var(--fg)] flex items-center gap-1">
                                  <span className="truncate">{authorName}</span>
                                  {(entry.is_verified || entry.verified_badge) && <VerifiedBadge size="xs" />}
                                </p>
                                {!hideLiveVotes && (
                                  <p className="text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-400">
                                    {new Intl.NumberFormat("en-IN").format(voteCount)} {voteCount === 1 ? "vote" : "votes"}
                                  </p>
                                )}
                              </div>
                            </div>

                            {canVoteEffective && !isParticipant && !isSelf ? (
                              <button
                                type="button"
                                disabled={isBusyHere || (hasVotedHere && !canUnvoteHere)}
                                title={
                                  hasVotedHere && canUnvoteHere
                                    ? "Click to remove your vote"
                                    : hasVotedHere
                                    ? "Vote recorded"
                                    : `Vote for ${authorName}`
                                }
                                aria-label={
                                  hasVotedHere && canUnvoteHere
                                    ? `Remove vote for ${authorName}`
                                    : `Vote for ${authorName}`
                                }
                                onClick={async () => {
                                  if (!user) {
                                    router.push(`/login?next=${encodeURIComponent(`/competitions/${compId}#submissions-gallery`)}`);
                                    return;
                                  }
                                  const target = subId || pid;
                                  const res = await onVote(target, isMultiRoundGallery ? effectiveRound : undefined);
                                  const ok = typeof res === "boolean" ? res : Boolean(res?.ok);
                                  if (!ok) return;
                                  const action: "voted" | "unvoted" =
                                    typeof res === "object" && res?.action
                                      ? res.action
                                      : hasVotedHere
                                      ? "unvoted"
                                      : "voted";
                                  const isNowVoted = action === "voted";
                                  const serverVotes =
                                    typeof res === "object" && typeof res?.audience_votes === "number"
                                      ? res.audience_votes
                                      : undefined;

                                  setVoteStateOverride((prev) => ({
                                    ...prev,
                                    ...(subId ? { [subId]: isNowVoted } : {}),
                                    ...(pid ? { [pid]: isNowVoted } : {}),
                                  }));
                                  setGalleryData((prev: any) => {
                                    if (!prev || !Array.isArray(prev.submissions)) return prev;
                                    const delta = isNowVoted ? 1 : -1;
                                    return {
                                      ...prev,
                                      total_votes: Math.max(0, (prev.total_votes || 0) + delta),
                                      submissions: prev.submissions.map((item: any) =>
                                        String(item.submission_id || item._id) === subId
                                          ? {
                                              ...item,
                                              audience_votes:
                                                serverVotes !== undefined
                                                  ? serverVotes
                                                  : Math.max(0, (item.audience_votes || 0) + delta),
                                              has_voted: isNowVoted,
                                              can_unvote: isNowVoted && !item.is_paid_vote,
                                            }
                                          : item
                                      ),
                                    };
                                  });
                                }}
                                className={cn(
                                  "group inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all active:scale-95",
                                  hasVotedHere && canUnvoteHere
                                    ? "border border-[#ff6a2b]/60 bg-[#ff6a2b]/20 text-orange-700 dark:text-orange-300 hover:border-white/30 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black"
                                    : hasVotedHere
                                    ? "border border-orange-500/45 bg-orange-500/20 text-orange-700 dark:text-orange-300 cursor-default"
                                    : "border border-orange-500/55 bg-orange-500/10 text-orange-700 dark:text-orange-300 hover:bg-[#ff6a2b] hover:text-white"
                                )}
                              >
                                {isBusyHere ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <Heart
                                    className={cn(
                                      "size-3.5 transition-colors",
                                      hasVotedHere
                                        ? "fill-[#ff6a2b] text-[#ff6a2b] group-hover:fill-none group-hover:text-current"
                                        : ""
                                    )}
                                  />
                                )}
                                {hasVotedHere && canUnvoteHere ? (
                                  <>
                                    <span className="group-hover:hidden">Voted</span>
                                    <span className="hidden group-hover:inline">Unvote</span>
                                  </>
                                ) : (
                                  <span>{hasVotedHere ? "Voted" : "Vote"}</span>
                                )}
                              </button>
                            ) : isSelf ? (
                              <span className="rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-1 text-[10.5px] font-bold text-amber-800 dark:text-amber-300">
                                Your Entry
                              </span>
                            ) : null}
                          </div>
                        </div>

                        {media.kind === "video" && media.url && media.url !== media.playableUrl && (
                          <a
                            href={media.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[10.5px] text-[var(--fg-subtle)] hover:underline inline-flex items-center gap-1 w-fit"
                          >
                            <Film className="size-3" /> Open Original Video
                          </a>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {!user && canVoteEffective && (
              <p className="text-[12px] text-[var(--fg-subtle)]">
                <Link href="/login" className="font-semibold text-[var(--accent)] hover:underline">
                  Sign in
                </Link>{" "}
                to vote for your favourite artwork or performance.
              </p>
            )}
          </div>
        )}
      </Reveal>

      {/* Lightbox Portal for High-Res Artwork Inspection */}
      {mounted &&
        lightbox &&
        createPortal(
          <AnimatePresence>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setLightbox(null)}
              className="fixed inset-0 z-[99995] flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
            >
              <motion.div
                initial={{ scale: 0.94, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.94, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="relative flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-slate-950 shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5 text-white">
                  <div className="min-w-0">
                    <h4 className="truncate text-sm font-bold">{lightbox.title}</h4>
                    <p className="text-xs text-white/60">
                      By {lightbox.author}
                      {lightbox.category ? ` • ${lightbox.category}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={lightbox.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                    >
                      <ExternalLink className="size-3.5" /> Original
                    </a>
                    <button
                      type="button"
                      onClick={() => setLightbox(null)}
                      className="grid size-8 cursor-pointer place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                </div>
                <div className="flex min-h-0 flex-1 items-center justify-center bg-black p-3">
                  <img
                    src={lightbox.url}
                    alt={lightbox.title}
                    referrerPolicy="no-referrer"
                    className="max-h-[75dvh] w-auto rounded-xl object-contain"
                  />
                </div>
              </motion.div>
            </motion.div>
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
