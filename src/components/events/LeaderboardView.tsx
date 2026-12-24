"use client";

import React, { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { Poppins } from "next/font/google";
import {
  Trophy,
  Search,
  ChevronLeft,
  SlidersHorizontal,
  Sparkles,
  Lock,
  CheckCircle2,
  Heart,
  Loader2,
  Clock,
  ShieldCheck,
  Share2,
  X,
  Flag,
  ArrowUpRight,
  Check,
  UserCheck,
  TrendingUp,
} from "lucide-react";
import { publicApi, competeApi } from "@/lib/api";
import { imageFor, cn } from "@/lib/utils";
import Link from "next/link";
import VerifiedBadge from "@/components/ui/VerifiedBadge";
import { useAuth, useTheme } from "@/components/motion/Providers";
import { useRealtimeSubscription } from "@/lib/realtime";
import { Podium3D, RankLaurel, type PodiumContestant } from "@/components/events/Podium3D";
import PublicSubmissionsGallery from "@/components/events/PublicSubmissionsGallery";

/* The app's display face (Poppins ExtraBold) — scoped to the leaderboard only. */
const poppins = Poppins({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-lb-display", display: "swap" });
const DISPLAY: React.CSSProperties = { fontFamily: "var(--font-lb-display), 'Inter', system-ui, sans-serif" };

/* brand palette: Orange · Black · White */
const RED = "#FF6A2B";
const OK = "#22C55E";
const GOLD = "#F5C542";
const MUTED = "#8A8A8A";
const RING = ["#FF6A2B", "#EA580C", "#F59E0B", "#FFFFFF", "#FB923C", "#525252", "#FDBA74"];

type Row = {
  rank?: number;
  name?: string;
  participant_id?: string;
  email?: string;
  profile_photo?: string;
  audience_votes?: number;
  raw_audience_votes?: number;
  judge_score?: number;
  raw_judge_score?: number;
  final_score?: number;
  points?: number;
  category?: string;
  is_verified?: boolean;
  verified_badge?: boolean;
  is_advancing?: boolean;
  round_status?: string;
  is_present?: boolean;
  ranking_mode?: string;
  audience_weight?: number;
  judge_weight?: number;
};

type Comp = {
  _id?: string;
  id?: string;
  title?: string;
  name?: string;
  prize?: string;
  prize_pool?: string;
  total_prize?: string;
  voting_end?: string;
  submission_deadline?: string;
  registration_deadline?: string;
  end_date?: string;
  judge_scoring_enabled?: boolean;
  audience_voting_enabled?: boolean;
  voting_status?: string;
};

const handle = (r: Row) =>
  "@" +
  ((r.email || r.participant_id || r.name || "player")
    .split("@")[0]
    .replace(/\s+/g, "_")
    .toLowerCase());

const nf = (n?: number) =>
  new Intl.NumberFormat("en-IN").format(Math.round(Number(n ?? 0)));

const pidOf = (r: Row | PodiumContestant) => r.participant_id || r.email || "";

function useCountdown(target?: string | null): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!target) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [target]);
  if (!target) return null;
  const end = new Date(target).getTime();
  if (!Number.isFinite(end)) return null;
  const ms = end - now;
  if (ms <= 0) return "Voting Ended";
  const total = Math.floor(ms / 1000);
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  if (d > 0) return `${d}d ${h}h ${m}m ${sec}s`;
  return `${h}h ${m}m ${sec}s`;
}

function Avatar({ row, size = 44, ring }: { row: Row; size?: number; ring?: string }) {
  return (
    <span
      className="relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--surface-2)]"
      style={{ width: size, height: size, border: `2px solid ${ring || "var(--border-strong)"}` }}
    >
      <img
        src={imageFor(row.profile_photo, row.rank ?? 0)}
        alt=""
        className="size-full rounded-full object-cover"
        loading="lazy"
      />
    </span>
  );
}

const LEADERBOARD_PAGE_SIZE = 30;

export default function LeaderboardView({
  competitions,
  initialCompId,
  initialRows,
  initialCategories,
  initialCategoryLeaderboards,
  initialIsScorePublic,
  initialRounds,
  initialRoundNumber,
  initialTotal,
  initialHasMore,
}: {
  competitions: Comp[];
  initialCompId?: string;
  initialRows: Row[];
  initialCategories?: string[];
  initialCategoryLeaderboards?: Record<string, Row[]>;
  initialIsScorePublic?: boolean;
  initialRounds?: any;
  initialRoundNumber?: number | null;
  initialTotal?: number;
  initialHasMore?: boolean;
}) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const urlCompId =
    searchParams?.get("competition") ||
    searchParams?.get("comp_id") ||
    searchParams?.get("id") ||
    "";

  const effectiveInitialId =
    urlCompId ||
    initialCompId ||
    competitions?.[0]?._id ||
    competitions?.[0]?.id ||
    "";

  const initialCompObj = useMemo(
    () => (competitions || []).find((c) => (c._id || c.id) === effectiveInitialId),
    [competitions, effectiveInitialId]
  );
  const resolvedInitialPub =
    initialIsScorePublic !== undefined
      ? Boolean(initialIsScorePublic)
      : Boolean((initialCompObj as any)?.score_visible_for_public ?? (initialCompObj as any)?.results_published ?? false);

  const { user } = useAuth();
  const { theme } = useTheme();
  const isLight = theme === "blue" || theme === "light";
  const [compId, setCompId] = useState<string>(effectiveInitialId);
  const [compList, setCompList] = useState<Comp[]>(competitions || []);
  const [rows, setRows] = useState<Row[]>(resolvedInitialPub ? initialRows || [] : []);
  const [activeCategory, setActiveCategory] = useState<string>("ALL");
  const [categories, setCategories] = useState<string[]>(initialCategories || []);
  const [categoryLeaderboards, setCategoryLeaderboards] = useState<Record<string, Row[]>>(
    resolvedInitialPub ? initialCategoryLeaderboards || {} : {}
  );
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [totalRows, setTotalRows] = useState<number>(
    initialTotal ?? (resolvedInitialPub && Array.isArray(initialRows) ? initialRows.length : 0)
  );
  const [hasMore, setHasMore] = useState<boolean>(Boolean(initialHasMore));
  const [q, setQ] = useState("");
  const [roundsData, setRoundsData] = useState<any | null>(initialRounds ?? null);
  const [activeRoundNumber, setActiveRoundNumber] = useState<number | null>(initialRoundNumber ?? null);
  const [isScorePublic, setIsScorePublic] = useState<boolean>(resolvedInitialPub);
  const hydratedInitialRef = useRef<boolean>(
    Boolean(initialCompId && initialRounds !== undefined && resolvedInitialPub && Array.isArray(initialRows) && initialRows.length > 0)
  );
  const reqIdRef = useRef(0);
  const rowsRef = useRef<Row[]>(rows);
  const isScorePublicRef = useRef<boolean>(isScorePublic);
  const compListRef = useRef<Comp[]>(compList);
  useEffect(() => {
    compListRef.current = compList;
  }, [compList]);
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);
  useEffect(() => {
    isScorePublicRef.current = isScorePublic;
  }, [isScorePublic]);

  /* ── Interactive Voting State ── */
  const [votingId, setVotingId] = useState<string | null>(null);
  const [voteToast, setVoteToast] = useState<{ tone: "success" | "error"; msg: string } | null>(null);
  const [bump, setBump] = useState<Record<string, number>>({});
  const [voted, setVoted] = useState<Set<string>>(new Set());
  const [paidVoted, setPaidVoted] = useState<Set<string>>(new Set());
  useEffect(() => setBump({}), [rows]);

  const [compDetail, setCompDetail] = useState<any | null>(null);
  const activeComp = useMemo(() => {
    const fromList = compList.find((c) => (c._id || c.id) === compId);
    if (compDetail && String(compDetail._id || compDetail.id) === String(compId)) {
      return { ...fromList, ...compDetail };
    }
    return fromList;
  }, [compList, compId, compDetail]);

  const rawVotingStatus = String((activeComp as any)?.voting_status || "").toUpperCase();
  const isVotingOpen = Boolean(
    activeComp?.audience_voting_enabled !== false &&
    (typeof (activeComp as any)?.can_vote === "boolean"
      ? (activeComp as any).can_vote
      : rawVotingStatus === "OPEN")
  );
  const isGalleryPublished = Boolean(
    (activeComp as any)?.submissions_published ||
      (activeComp as any)?.gallery_published ||
      (activeComp as any)?.public_voting_gallery_enabled
  );

  const userEmail = user?.email?.toLowerCase().trim();
  const userVoteKey = userEmail ? `uti_votes_${userEmail}` : null;
  const isMultiRound = Boolean(roundsData && roundsData.rounds && roundsData.rounds.length > 1);
  const currentRoundNum = activeRoundNumber ?? roundsData?.current_round ?? 1;
  const voteScope = isMultiRound && currentRoundNum ? `${compId}#r${currentRoundNum}` : String(compId);

  const persistVotedKeys = useCallback(
    (keys: string[], action: "voted" | "unvoted") => {
      if (!userVoteKey || !compId) return;
      try {
        const stored = localStorage.getItem(userVoteKey);
        const all = stored ? JSON.parse(stored) : {};
        const nextSet = new Set<string>(all[voteScope] || []);
        keys.filter(Boolean).forEach((k) => {
          if (action === "unvoted") {
            nextSet.delete(k);
            nextSet.delete(k.toLowerCase());
          } else {
            nextSet.add(k);
          }
        });
        all[voteScope] = Array.from(nextSet);
        localStorage.setItem(userVoteKey, JSON.stringify(all));
      } catch {}
    },
    [userVoteKey, compId, voteScope]
  );

  // Sync user's votes directly from backend (authoritative), falling back to localStorage only if unavailable
  useEffect(() => {
    if (!compId || !userEmail) {
      setVoted(new Set());
      setPaidVoted(new Set());
      setBump({});
      return;
    }
    let alive = true;
    competeApi
      .myVotes(compId, isMultiRound ? currentRoundNum : undefined)
      .then((res) => {
        if (!alive || !res) return;
        const nextVoted = new Set<string>();
        const nextPaid = new Set<string>();
        (res.voted_ids || []).forEach((v) => {
          if (v) nextVoted.add(String(v));
        });
        (res.votes || []).forEach((v) => {
          if (v.participant_id) nextVoted.add(v.participant_id);
          if (v.submission_id) nextVoted.add(v.submission_id);
          if (v.is_paid_pack) {
            if (v.participant_id) {
              nextPaid.add(v.participant_id);
              nextPaid.add(v.participant_id.toLowerCase());
            }
            if (v.submission_id) {
              nextPaid.add(v.submission_id);
              nextPaid.add(v.submission_id.toLowerCase());
            }
          }
        });
        setVoted(nextVoted);
        setPaidVoted(nextPaid);
        if (userVoteKey) {
          try {
            const stored = localStorage.getItem(userVoteKey);
            const all = stored ? JSON.parse(stored) : {};
            all[voteScope] = Array.from(nextVoted);
            localStorage.setItem(userVoteKey, JSON.stringify(all));
          } catch {}
        }
      })
      .catch(() => {
        if (!alive || !userVoteKey) return;
        try {
          const stored = localStorage.getItem(userVoteKey);
          if (stored) {
            const parsed = JSON.parse(stored);
            setVoted(new Set<string>(parsed[voteScope] || []));
          }
        } catch {
          setVoted(new Set());
        }
      });
    return () => {
      alive = false;
    };
  }, [compId, userEmail, userVoteKey, voteScope, isMultiRound, currentRoundNum]);

  const handleGalleryVote = useCallback(
    async (
      targetId: string,
      roundNumber?: number
    ): Promise<{ ok: boolean; action?: "voted" | "unvoted"; audience_votes?: number }> => {
      if (!targetId || !compId) return { ok: false };
      if (!user) {
        router.push(`/login?next=${encodeURIComponent(`${pathname}?competition=${compId}`)}`);
        return { ok: false };
      }
      const targetLow = targetId.toLowerCase();
      if ((voted.has(targetId) || voted.has(targetLow)) && (paidVoted.has(targetId) || paidVoted.has(targetLow))) {
        setVoteToast({ tone: "error", msg: "Paid vote packs cannot be unvoted." });
        setTimeout(() => setVoteToast(null), 4000);
        return { ok: false };
      }
      setVotingId(targetId);
      try {
        const effRound = roundNumber ?? (isMultiRound ? currentRoundNum : undefined);
        const res = await competeApi.vote(compId, targetId, "WEBSITE", {
          toggle: true,
          round_number: effRound,
        });
        const action: "voted" | "unvoted" =
          res?.action === "unvoted" || res?.voted === false ? "unvoted" : "voted";
        const canonicalPid = res?.participant_id ? String(res.participant_id) : "";
        const subId = res?.submission_id ? String(res.submission_id) : "";
        const keys = [targetId, targetLow, canonicalPid, canonicalPid.toLowerCase(), subId, subId.toLowerCase()].filter(Boolean);
        setVoted((prev) => {
          const next = new Set(prev);
          if (action === "unvoted") {
            keys.forEach((k) => next.delete(k));
          } else {
            keys.forEach((k) => next.add(k));
          }
          return next;
        });
        persistVotedKeys(keys, action);
        setVoteToast({
          tone: "success",
          msg:
            action === "unvoted"
              ? "Vote removed successfully."
              : "★ Vote Counted! Thank you for voting.",
        });
        setTimeout(() => setVoteToast(null), 4000);
        return {
          ok: true,
          action,
          audience_votes: typeof res?.audience_votes === "number" ? res.audience_votes : undefined,
        };
      } catch (e: any) {
        const msg = e?.message || "Could not update your vote.";
        setVoteToast({ tone: "error", msg });
        setTimeout(() => setVoteToast(null), 4000);
        return { ok: false };
      } finally {
        setVotingId(null);
      }
    },
    [compId, user, router, pathname, voted, paidVoted, isMultiRound, currentRoundNum, persistVotedKeys]
  );

  const handleVote = async (r: Row | PodiumContestant) => {
    const pId = pidOf(r);
    const who = r.name || "the contestant";
    if (!pId || !compId) return;

    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`${pathname}?competition=${compId}`)}`);
      return;
    }

    const pIdLow = pId.toLowerCase();
    const isPaidHere = paidVoted.has(pId) || paidVoted.has(pIdLow);
    const wasVoted = voted.has(pId) || voted.has(pIdLow);
    if (wasVoted && isPaidHere) {
      setVoteToast({ tone: "error", msg: "Paid vote packs cannot be unvoted." });
      setTimeout(() => setVoteToast(null), 3500);
      return;
    }

    // Prevent self-vote
    const uEmail = user.email?.toLowerCase().trim();
    const rEmail = (r.email || r.participant_id || "").toLowerCase().trim();
    if (uEmail && rEmail && uEmail === rEmail) {
      setVoteToast({ tone: "error", msg: "Contestants cannot vote for their own entry." });
      setTimeout(() => setVoteToast(null), 3500);
      return;
    }

    const optimisticDelta = wasVoted ? -1 : 1;
    setVoted((prev) => {
      const next = new Set(prev);
      if (wasVoted) {
        next.delete(pId);
        next.delete(pIdLow);
      } else {
        next.add(pId);
      }
      return next;
    });
    setBump((b) => ({ ...b, [pId]: (b[pId] || 0) + optimisticDelta }));
    setVotingId(pId);

    try {
      const res = await competeApi.vote(compId, pId, "WEBSITE", {
        toggle: true,
        round_number: isMultiRound ? currentRoundNum : undefined,
      });
      const action: "voted" | "unvoted" =
        res?.action === "unvoted" || res?.voted === false ? "unvoted" : "voted";
      const canonicalPid = res?.participant_id ? String(res.participant_id) : "";
      const subId = res?.submission_id ? String(res.submission_id) : "";
      const keys = [pId, pIdLow, canonicalPid, canonicalPid.toLowerCase(), subId, subId.toLowerCase()].filter(Boolean);

      setVoted((prev) => {
        const next = new Set(prev);
        if (action === "unvoted") {
          keys.forEach((k) => next.delete(k));
        } else {
          keys.forEach((k) => next.add(k));
        }
        return next;
      });
      persistVotedKeys(keys, action);
      setVoteToast({
        tone: "success",
        msg:
          action === "unvoted"
            ? `Vote removed for ${who}.`
            : `★ Vote Counted! You backed ${who}. Rankings update live.`,
      });
      setTimeout(() => setVoteToast(null), 4000);

      // Refresh current round & category standings
      if (isMultiRound && currentRoundNum) {
        publicApi.roundLeaderboard(compId, currentRoundNum).then((d: any) => applyBoard(d, compId)).catch(() => {});
      } else {
        publicApi.leaderboard(compId).then((d: any) => applyBoard(d, compId)).catch(() => {});
      }
    } catch (e: any) {
      const msg = e?.message || "Could not update vote right now.";
      // Revert optimistic toggle
      setVoted((prev) => {
        const next = new Set(prev);
        if (wasVoted) {
          next.add(pId);
        } else {
          next.delete(pId);
          next.delete(pIdLow);
        }
        return next;
      });
      setBump((b) => ({ ...b, [pId]: (b[pId] || 0) - optimisticDelta }));
      setVoteToast({ tone: "error", msg });
      setTimeout(() => setVoteToast(null), 4000);
    } finally {
      setVotingId(null);
    }
  };

  const applyBoard = useCallback(
    (d: any, targetId: string, roundsMeta?: any, roundNum?: number, append: boolean = false) => {
      const activeCompObj = compListRef.current.find((c: any) => (c._id || c.id) === targetId);
      const isPub =
        d?.score_visible_for_public !== undefined
          ? Boolean(d.score_visible_for_public)
          : d?.is_published !== undefined
          ? Boolean(d.is_published)
          : Boolean(
              (activeCompObj as any)?.score_visible_for_public ??
                (activeCompObj as any)?.results_published ??
                false
            );
      const incomingRows: Row[] = isPub && Array.isArray(d?.leaderboard) ? d.leaderboard : [];
      const nextCats = Array.isArray(d?.categories) ? d.categories : [];
      const nextCatLbs =
        isPub && d?.category_leaderboards && typeof d.category_leaderboards === "object"
          ? d.category_leaderboards
          : {};
      const nextTotal = typeof d?.total === "number" ? d.total : incomingRows.length;
      const nextHasMore = Boolean(d?.has_more);

      setIsScorePublic(isPub);
      setTotalRows(nextTotal);
      setHasMore(nextHasMore);
      setRows((prev) => {
        if (!append) return incomingRows;
        const seen = new Set(prev.map((r) => pidOf(r)));
        const merged = [...prev];
        for (const r of incomingRows) {
          const key = pidOf(r);
          if (!key || !seen.has(key)) {
            if (key) seen.add(key);
            merged.push(r);
          }
        }
        return merged;
      });
      if (nextCats.length > 0 || !append) setCategories(nextCats);
      if (!append) setCategoryLeaderboards(nextCatLbs);

      if (!append) {
        const cacheEntry: CachedBoard = {
          rows: incomingRows,
          categories: nextCats,
          categoryLeaderboards: nextCatLbs,
          isScorePublic: isPub,
          roundsData: roundsMeta ?? null,
          roundNum: roundNum ?? 1,
          total: nextTotal,
          hasMore: nextHasMore,
        };
        boardCacheRef.current.set(targetId, cacheEntry);
        if (roundNum != null) {
          roundCacheRef.current.set(`${targetId}#r${roundNum}`, cacheEntry);
        }
      }
    },
    []
  );

  type CachedBoard = {
    rows: Row[];
    categories: string[];
    categoryLeaderboards: Record<string, Row[]>;
    isScorePublic: boolean;
    roundsData: any;
    roundNum: number;
    total: number;
    hasMore: boolean;
  };
  const boardCacheRef = useRef<Map<string, CachedBoard>>(new Map());
  const roundCacheRef = useRef<Map<string, CachedBoard>>(new Map());
  const prevUrlCompIdRef = useRef<string>(urlCompId);

  // Seed cache with SSR-provided initial competition so switching back to it is instant
  useEffect(() => {
    if (initialCompId && resolvedInitialPub && Array.isArray(initialRows) && initialRows.length > 0 && !boardCacheRef.current.has(initialCompId)) {
      const seed: CachedBoard = {
        rows: initialRows,
        categories: initialCategories || [],
        categoryLeaderboards: initialCategoryLeaderboards || {},
        isScorePublic: resolvedInitialPub,
        roundsData: initialRounds ?? null,
        roundNum: initialRoundNumber ?? 1,
        total: initialTotal ?? initialRows.length,
        hasMore: Boolean(initialHasMore),
      };
      boardCacheRef.current.set(initialCompId, seed);
      roundCacheRef.current.set(`${initialCompId}#r${initialRoundNumber ?? 1}`, seed);
    }
  }, [initialCompId, initialRows, initialCategories, initialCategoryLeaderboards, initialRounds, initialRoundNumber, initialTotal, initialHasMore, resolvedInitialPub]);

  const fetchRoundOrOverallBoard = useCallback(
    (
      id: string,
      roundNum: number | null,
      multi: boolean,
      opts?: { category?: string; skip?: number; limit?: number }
    ) => {
      const qOpts = {
        ...(opts?.category && opts.category !== "ALL" ? { category: opts.category } : {}),
        skip: opts?.skip ?? 0,
        limit: opts?.limit ?? LEADERBOARD_PAGE_SIZE,
        include_categories: false,
      };
      return multi && roundNum
        ? publicApi.roundLeaderboard(id, roundNum, qOpts)
        : publicApi.leaderboard(id, qOpts);
    },
    []
  );

  const loadCompBoardData = useCallback(async (id: string, targetRound?: number, cat?: string) => {
    const rResult = await publicApi.rounds(id).catch(() => null);
    const hasRounds = Boolean(rResult && Array.isArray(rResult.rounds) && rResult.rounds.length > 0);
    const multi = Boolean(rResult && Array.isArray(rResult.rounds) && rResult.rounds.length > 1);
    const activeR = targetRound ?? rResult?.current_round ?? 1;
    const qOpts = {
      ...(cat && cat !== "ALL" ? { category: cat } : {}),
      skip: 0,
      limit: LEADERBOARD_PAGE_SIZE,
      include_categories: false,
    };

    const d = multi
      ? await publicApi.roundLeaderboard(id, activeR, qOpts).catch(() => null)
      : await publicApi.leaderboard(id, qOpts).catch(() => null);

    return { rData: hasRounds ? rResult : null, activeR, d };
  }, []);

  useEffect(() => {
    if (!compId) {
      setCompDetail(null);
      return;
    }
    let alive = true;
    publicApi
      .competition(compId)
      .then((d: any) => {
        if (!alive || !d) return;
        setCompDetail(d);
        const explicitPub =
          d.score_visible_for_public !== undefined
            ? Boolean(d.score_visible_for_public)
            : d.results_published !== undefined
            ? Boolean(d.results_published)
            : undefined;
        if (explicitPub === false) {
          setIsScorePublic(false);
          setRows([]);
          setCategoryLeaderboards({});
          boardCacheRef.current.delete(compId);
        } else if (explicitPub === true) {
          const needsFetch = !isScorePublicRef.current || rowsRef.current.length === 0;
          if (!needsFetch) {
            setIsScorePublic(true);
          } else {
            boardCacheRef.current.delete(compId);
            const rid = ++reqIdRef.current;
            setLoading(true);
            loadCompBoardData(compId)
              .then(({ rData, activeR, d: freshBoard }) => {
                if (!alive || rid !== reqIdRef.current) return;
                setRoundsData(rData);
                setActiveRoundNumber(activeR);
                applyBoard(freshBoard || {}, compId, rData, activeR);
              })
              .catch(() => {})
              .finally(() => {
                if (alive && rid === reqIdRef.current) setLoading(false);
              });
          }
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [compId, loadCompBoardData, applyBoard]);

  const pick = useCallback(
    async (id: string, targetRound?: number) => {
      if (!id) return;
      const rid = ++reqIdRef.current;

      const cached = !targetRound ? boardCacheRef.current.get(id) : undefined;
      if (cached) {
        setRoundsData(cached.roundsData);
        setActiveRoundNumber(cached.roundNum);
        setIsScorePublic(cached.isScorePublic);
        setRows(cached.rows);
        setCategories(cached.categories);
        setCategoryLeaderboards(cached.categoryLeaderboards);
        setTotalRows(cached.total);
        setHasMore(cached.hasMore);
        setLoading(false);
        // Never freeze an empty or unpublished cached board — refresh live in background.
        if (!cached.isScorePublic || cached.rows.length === 0) {
          loadCompBoardData(id, targetRound)
            .then(({ rData, activeR, d }) => {
              if (rid !== reqIdRef.current) return;
              setRoundsData(rData);
              setActiveRoundNumber(activeR);
              applyBoard(d || {}, id, rData, activeR);
            })
            .catch(() => {});
        }
        return;
      } else {
        // Clear previous competition's rows immediately so wrong podium never lingers while loading
        if (id !== initialCompId || !rows.length) {
          setRows([]);
        }
        setRoundsData(null);
        setLoading(true);
      }

      try {
        const { rData, activeR, d } = await loadCompBoardData(id, targetRound);
        if (rid !== reqIdRef.current) return;

        setRoundsData(rData);
        setActiveRoundNumber(activeR);
        applyBoard(d || {}, id, rData, activeR);
      } catch {
        if (rid === reqIdRef.current && !cached) {
          setRows([]);
          setCategories([]);
          setCategoryLeaderboards({});
        }
      } finally {
        if (rid === reqIdRef.current) {
          setLoading(false);
        }
      }
    },
    [applyBoard, loadCompBoardData, initialCompId, rows.length]
  );

  const handleSelectRound = async (roundNum: number) => {
    if (!compId || roundNum === activeRoundNumber) return;
    const rid = ++reqIdRef.current;
    const rKey = `${compId}#r${roundNum}`;
    const cachedRound = activeCategory === "ALL" ? roundCacheRef.current.get(rKey) : undefined;

    setActiveRoundNumber(roundNum);
    if (cachedRound) {
      setIsScorePublic(cachedRound.isScorePublic);
      setRows(cachedRound.rows);
      setCategories(cachedRound.categories);
      setCategoryLeaderboards(cachedRound.categoryLeaderboards);
      setTotalRows(cachedRound.total);
      setHasMore(cachedRound.hasMore);
      setLoading(false);
    } else {
      // Clear stale previous round rows immediately so 4->2 or 2->4 never blinks during fetch
      setRows([]);
      setCategoryLeaderboards({});
      setTotalRows(0);
      setHasMore(false);
      setLoading(true);
    }

    try {
      const d: any = await publicApi.roundLeaderboard(compId, roundNum, {
        ...(activeCategory !== "ALL" ? { category: activeCategory } : {}),
        skip: 0,
        limit: LEADERBOARD_PAGE_SIZE,
        include_categories: false,
      });
      if (rid !== reqIdRef.current) return;
      applyBoard(d, compId, roundsData, roundNum);
    } catch {
      if (rid === reqIdRef.current && !cachedRound) {
        setRows([]);
        setCategories([]);
        setCategoryLeaderboards({});
        setTotalRows(0);
        setHasMore(false);
      }
    } finally {
      if (rid === reqIdRef.current) {
        setLoading(false);
      }
    }
  };

  const handleSelectCategory = async (cat: string) => {
    setActiveCategory(cat);
    if (!compId) return;
    // If all contestants are already loaded client-side, filtering locally needs zero API hits
    if (!hasMore && activeCategory === "ALL" && rows.length > 0 && rows.length >= totalRows) {
      return;
    }
    const rid = ++reqIdRef.current;
    setLoading(true);
    try {
      const d: any = await fetchRoundOrOverallBoard(compId, activeRoundNumber, isMultiRound, {
        category: cat,
        skip: 0,
      });
      if (rid !== reqIdRef.current) return;
      applyBoard(d, compId, roundsData, activeRoundNumber ?? undefined);
    } catch {
      // keep existing state on transient error
    } finally {
      if (rid === reqIdRef.current) setLoading(false);
    }
  };

  const handleLoadMore = async () => {
    if (!compId || !hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const d: any = await fetchRoundOrOverallBoard(compId, activeRoundNumber, isMultiRound, {
        category: activeCategory,
        skip: rows.length,
      });
      applyBoard(d, compId, roundsData, activeRoundNumber ?? undefined, true);
    } catch {
      // ignored
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    if (Array.isArray(competitions) && competitions.length > 0) {
      setCompList((prev) => {
        const map = new Map<string, Comp>();
        for (const c of competitions) {
          const cid = c._id || c.id;
          if (cid) map.set(cid, c);
        }
        for (const c of prev) {
          const cid = c._id || c.id;
          if (cid && !map.has(cid)) map.set(cid, c);
        }
        return Array.from(map.values());
      });
    }
  }, [competitions]);

  useEffect(() => {
    if (compId && !compList.some((c) => (c._id || c.id) === compId)) {
      publicApi
        .competition(compId)
        .then((single) => {
          if (single && (single._id || single.id)) {
            setCompList((prev) => {
              const sid = single._id || single.id;
              if (prev.some((c) => (c._id || c.id) === sid)) return prev;
              return [single, ...prev];
            });
          }
        })
        .catch(() => {});
    }
  }, [compId, compList]);

  // Only sync URL -> state when urlCompId itself changes from external link navigation
  useEffect(() => {
    if (urlCompId !== prevUrlCompIdRef.current) {
      prevUrlCompIdRef.current = urlCompId;
      if (urlCompId && urlCompId !== compId) {
        setActiveCategory("ALL");
        setActiveRoundNumber(null);
        setCompId(urlCompId);
      }
    }
  }, [urlCompId, compId]);

  // Load rounds & standings only when compId wasn't already hydrated by SSR
  useEffect(() => {
    if (!compId) return;
    if (hydratedInitialRef.current && compId === initialCompId) {
      hydratedInitialRef.current = false;
      return;
    }
    pick(compId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compId]);

  useRealtimeSubscription(
    compId ? [`competition:${compId}`, "admin:competitions", "global"] : ["global"],
    useCallback(
      (evt) => {
        const data = evt.data || {};
        const targetCid = String(data.competition_id || evt.channel?.replace("competition:", "") || "");
        if (compId && targetCid && targetCid !== String(compId)) {
          return;
        }

        const eventRound = data.round_number != null ? Number(data.round_number) : null;
        const matchesCurrentRound =
          !isMultiRound || !eventRound || !activeRoundNumber || eventRound === Number(activeRoundNumber);

        const evtName = String(data.type || evt.event || "").toUpperCase();
        if (evtName === "SUBMISSIONS_PUBLISHED" || evtName === "SUBMISSIONS_UNPUBLISHED") {
          if (compId) {
            publicApi.competition(compId).then((d: any) => d && setCompDetail(d)).catch(() => {});
          }
          return;
        }
        if (evtName === "SCORES_VISIBILITY_CHANGED" || evtName === "RESULTS_PUBLISHED") {
          const nextPub = Boolean(data.score_visible_for_public ?? data.results_published ?? false);
          setIsScorePublic(nextPub);
          if (!nextPub) {
            setRows([]);
            setCategoryLeaderboards({});
          }
          if (compId) {
            boardCacheRef.current.delete(compId);
            publicApi.competition(compId).then((d: any) => d && setCompDetail(d)).catch(() => {});
            fetchRoundOrOverallBoard(compId, activeRoundNumber, isMultiRound, { category: activeCategory })
              .then((d: any) => applyBoard(d, compId, roundsData, activeRoundNumber ?? undefined))
              .catch(() => {});
          }
          return;
        }

        if (
          Array.isArray(data.leaderboard) &&
          data.leaderboard.length > 0 &&
          matchesCurrentRound &&
          (data.score_visible_for_public === true || data.is_published === true)
        ) {
          applyBoard(data, compId, roundsData, activeRoundNumber ?? undefined);
        } else if (compId) {
          fetchRoundOrOverallBoard(compId, activeRoundNumber, isMultiRound, { category: activeCategory })
            .then((d: any) => applyBoard(d, compId, roundsData, activeRoundNumber ?? undefined))
            .catch(() => {});
        }
      },
      [compId, activeRoundNumber, isMultiRound, activeCategory, roundsData, applyBoard, fetchRoundOrOverallBoard]
    ),
    400
  );

  const handleSelectComp = (newId: string) => {
    if (!newId) return;
    setActiveCategory("ALL");
    setActiveRoundNumber(null);
    if (newId === compId) {
      pick(newId);
    } else {
      setCompId(newId);
    }
    // Update address bar synchronously without triggering a slow dynamic SSR reload
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      params.set("competition", newId);
      prevUrlCompIdRef.current = newId;
      window.history.replaceState(null, "", `${pathname}?${params.toString()}`);
    }
  };

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    if (Array.isArray(categories)) {
      for (const c of categories) {
        if (c && typeof c === "string" && c.trim()) set.add(c.trim());
      }
    }
    if (categoryLeaderboards && typeof categoryLeaderboards === "object") {
      for (const k of Object.keys(categoryLeaderboards)) {
        if (k && k.trim()) set.add(k.trim());
      }
    }
    for (const r of rows) {
      if (r.category && typeof r.category === "string" && r.category.trim()) {
        set.add(r.category.trim());
      }
    }
    const compCats = (activeComp as any)?.categories;
    if (Array.isArray(compCats)) {
      for (const c of compCats) {
        const name = typeof c === "string" ? c : c?.name;
        if (name && typeof name === "string" && name.trim()) set.add(name.trim());
      }
    }
    return Array.from(set);
  }, [categories, categoryLeaderboards, rows, activeComp]);

  /** Normalizes scores/votes and ranks all contestants (including 0-point entries) descending. */
  const normalizeAndRankRows = useCallback(
    (list: any[]) => {
      if (!Array.isArray(list) || list.length === 0) return [];

      const enriched = list.map((r: any) => {
        const pid = pidOf(r);
        const rawFinal = r.final_score ?? r.total_score ?? r.score ?? r.points;
        const votes = Number(r.audience_votes ?? r.raw_audience_votes ?? 0) + (bump[pid] || 0);
        const judge = Number(r.judge_score ?? r.raw_judge_score ?? 0);
        const effectivePoints =
          rawFinal != null && Number(rawFinal) > 0 ? Number(rawFinal) : judge > 0 ? judge : votes;
        return {
          ...r,
          audience_votes: votes,
          judge_score: judge,
          final_score: effectivePoints,
          points: effectivePoints,
        };
      });

      enriched.sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        if (b.judge_score !== a.judge_score) return b.judge_score - a.judge_score;
        return b.audience_votes - a.audience_votes;
      });

      return enriched.map((r, i) => ({
        ...r,
        rank: i + 1,
      }));
    },
    [bump]
  );

  const allNormalizedRows = useMemo(
    () => normalizeAndRankRows(rows),
    [rows, normalizeAndRankRows]
  );

  const categoryRows = useMemo(() => {
    if (activeCategory === "ALL") return allNormalizedRows;

    const cClean = activeCategory.trim().toLowerCase();
    const precalcKey = Object.keys(categoryLeaderboards).find(
      (k) => k.trim().toLowerCase() === cClean
    );
    const precalc = precalcKey ? categoryLeaderboards[precalcKey] : undefined;
    if (Array.isArray(precalc) && precalc.length > 0) {
      return normalizeAndRankRows(precalc);
    }

    const filteredList = allNormalizedRows.filter(
      (r) => (r.category || "").trim().toLowerCase() === cClean
    );
    return filteredList.map((r, idx) => ({
      ...r,
      rank: idx + 1,
    }));
  }, [activeCategory, allNormalizedRows, categoryLeaderboards, normalizeAndRankRows]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const cat of availableCategories) {
      const cClean = cat.trim().toLowerCase();
      const precalcKey = Object.keys(categoryLeaderboards).find((k) => k.trim().toLowerCase() === cClean);
      const precalc = precalcKey ? categoryLeaderboards[precalcKey] : undefined;
      if (Array.isArray(precalc) && precalc.length > 0) {
        counts[cat] = precalc.length;
      } else {
        counts[cat] = allNormalizedRows.filter(
          (r) => (r.category || "").trim().toLowerCase() === cClean
        ).length;
      }
    }
    return counts;
  }, [availableCategories, categoryLeaderboards, allNormalizedRows]);

  const data = categoryRows;
  const top1 = data[0] || null;
  const top2 = data[1] || null;
  const top3 = data[2] || null;
  const hasAnyPublicPoints = data.some(
    (r) => Number(r.final_score ?? r.points ?? r.judge_score ?? r.audience_votes ?? 0) > 0
  );

  const userContestantRow = useMemo(() => {
    if (!user?.email) return null;
    const cleanUserEmail = user.email.trim().toLowerCase();
    return allNormalizedRows.find((r) => {
      const rEmail = (r.email || r.participant_id || "").trim().toLowerCase();
      return rEmail === cleanUserEmail;
    });
  }, [user, allNormalizedRows]);

  const filtered = useMemo(
    () =>
      data.filter(
        (r) =>
          !q ||
          (r.name || "").toLowerCase().includes(q.toLowerCase()) ||
          handle(r).includes(q.toLowerCase())
      ),
    [data, q]
  );

  const deadline =
    activeComp?.voting_end ||
    activeComp?.submission_deadline ||
    activeComp?.registration_deadline ||
    activeComp?.end_date ||
    null;
  const timeLeft = useCountdown(deadline);

  const prizeRaw = String(
    activeComp?.prize ?? activeComp?.prize_pool ?? activeComp?.total_prize ?? ""
  ).trim();
  const prizeTitle = prizeRaw
    ? /prize/i.test(prizeRaw)
      ? prizeRaw
      : `${prizeRaw} Championship Prize Pool`
    : activeComp?.title || activeComp?.name || "Official Championship Leaderboard";

  /* ── app-parity derived state ───────────────────────────────────────── */
  const liveRound = roundsData?.current_round ?? 1;
  const roundInfo: any = isMultiRound ? roundsData.rounds.find((r: any) => r.round_number === currentRoundNum) : null;
  const roundUpcoming = String(roundInfo?.status || "").toUpperCase() === "UPCOMING";
  const advancingCount: number | null = roundInfo?.advancing_count ?? null;
  /** votes only land while voting is open, and only in the live round */
  const canVote = isVotingOpen && (!isMultiRound || currentRoundNum === liveRound);

  /* a round that hasn't started has no scores — show who qualified into it */
  const [qualified, setQualified] = useState<any[] | null>(null);
  useEffect(() => {
    if (!roundUpcoming || !compId) {
      setQualified(null);
      return;
    }
    let alive = true;
    setQualified(null);
    publicApi
      .roundContestants(compId, currentRoundNum, activeCategory !== "ALL" ? activeCategory : undefined)
      .then((d: any) => alive && setQualified(Array.isArray(d?.contestants) ? d.contestants : []))
      .catch(() => alive && setQualified([]));
    return () => {
      alive = false;
    };
  }, [roundUpcoming, compId, currentRoundNum, activeCategory]);

  /* what SCORE and VOTES mean, straight off the ranking service's own fields */
  const scoreNote = useMemo(() => {
    const first: any = rows[0];
    const mode = String(first?.ranking_mode || "").toUpperCase();
    const pct = (w: any) => {
      const n = Number(w) || 0;
      return Math.round(n <= 1 ? n * 100 : n);
    };
    const votes = "VOTES are weighted vote points.";
    if (mode === "COMBINED_AUDIENCE_AND_JUDGES") {
      let a = pct(first?.audience_weight);
      let j = pct(first?.judge_weight);
      if (!a && !j) a = j = 50;
      return `SCORE out of 100 — judges ${j}% + audience ${a}%. ${votes}`;
    }
    if (mode === "AUDIENCE_VOTING_ONLY") return `SCORE comes from audience votes. ${votes}`;
    if (mode === "JUDGES_SCORE_ONLY") return "SCORE is the judges' marks — votes don't change the ranking.";
    return null;
  }, [rows]);

  const [searchFocused, setSearchFocused] = useState(false);
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = typeof window !== "undefined" ? `${window.location.origin}/leaderboard?competition=${compId}` : "";
    const title = activeComp?.title || activeComp?.name || "Leaderboard";
    try {
      if (navigator.share) {
        await navigator.share({ title, text: `${title} is live on Upgrade Talents India — check the leaderboard and vote!`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  };

  const compTitle = activeComp?.title || activeComp?.name || "";
  const fmt = (n?: number) => {
    const v = Number(n ?? 0);
    return Number.isInteger(v) ? v.toLocaleString("en-IN") : v.toFixed(2).replace(/\.?0+$/, "");
  };
  const iconBtn =
    "relative grid size-10 shrink-0 cursor-pointer place-items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg)] shadow-sm transition hover:bg-[var(--surface-2)] active:scale-95";
  const goldInk = isLight ? "#b45309" : GOLD;
  const okInk = isLight ? "#15803d" : OK;

  return (
    <section className={cn("container-x relative pb-24 pt-8 md:pt-12", poppins.variable)}>
      {/* vote toast */}
      {voteToast && (
        <div className="pointer-events-none fixed left-1/2 top-24 z-50 w-[92vw] max-w-md -translate-x-1/2">
          <div
            className={cn(
              "flex items-center gap-3 rounded-2xl border bg-[var(--surface)] p-3.5 text-[13px] font-semibold text-[var(--fg)] shadow-2xl backdrop-blur-xl",
              voteToast.tone === "success" ? "border-emerald-500/40" : "border-[#FF6A2B]/50"
            )}
          >
            {voteToast.tone === "success" ? (
              <CheckCircle2 className="size-5 shrink-0" style={{ color: okInk }} />
            ) : (
              <ShieldCheck className="size-5 shrink-0" style={{ color: RED }} />
            )}
            <span>{voteToast.msg}</span>
          </div>
        </div>
      )}

      {/* the board — blends seamlessly with both dark & light page backgrounds */}
      <div className="relative mx-auto max-w-[760px] text-[var(--fg)]">

        {/* top bar: back · title · share + competition picker */}
        <div className="relative flex items-center justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
          <Link href={compId ? `/competitions/${compId}` : "/competitions"} aria-label="Back to competition" className={iconBtn}>
            <ChevronLeft className="size-[22px]" strokeWidth={2.4} />
          </Link>
          <div className="min-w-0 flex-1 text-center">
            <p className="text-[19px] font-bold tracking-[-0.3px] text-[var(--fg)]">Leaderboard</p>
            {compTitle ? <p className="mt-px truncate text-[11px] font-medium text-[var(--fg-muted)]">{compTitle}</p> : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {compId ? (
              <button type="button" onClick={share} aria-label="Share leaderboard" className={iconBtn}>
                {copied ? <Check className="size-[17px]" /> : <Share2 className="size-[17px]" />}
              </button>
            ) : null}
            {compList.length > 0 ? (
              <label className={iconBtn} aria-label="Choose competition">
                <SlidersHorizontal className="size-[18px]" />
                <select
                  value={compId}
                  onChange={(e) => handleSelectComp(e.target.value)}
                  className="absolute inset-0 cursor-pointer opacity-0"
                  aria-label="Choose competition"
                >
                  {compList.map((c) => (
                    <option key={c._id || c.id} value={c._id || c.id} className="bg-[var(--surface)] text-[var(--fg)]">
                      {c.title || c.name || "Competition"}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        </div>

        <div className="relative pt-4">
          {/* competition pills */}
          {compList.length > 1 && (
            <div className="flex gap-2 overflow-x-auto px-4 pb-2 sm:px-6 [scrollbar-width:none]">
              {compList.map((c) => {
                const id = (c._id || c.id) as string;
                const on = id === compId;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectComp(id)}
                    className={cn(
                      "h-8 shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-3.5 text-xs font-bold transition-all active:scale-95",
                      on
                        ? "border-[#FF6A2B] bg-[#FF6A2B] text-white shadow-sm"
                        : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]"
                    )}
                  >
                    {c.title || c.name}
                  </button>
                );
              })}
            </div>
          )}

          {/* round switch — real names + status, like the app */}
          {isMultiRound && (
            <div className="overflow-x-auto px-4 sm:px-6 [scrollbar-width:none]">
              <div className="mx-auto mb-3 mt-1 flex w-max gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-2)] p-1">
                {roundsData.rounds.map((rd: any) => {
                  const on = currentRoundNum === rd.round_number;
                  const st = roundTone(rd.status, isLight);
                  return (
                    <button
                      key={rd.round_number}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      onClick={() => handleSelectRound(rd.round_number)}
                      className={cn(
                        "flex min-h-[46px] cursor-pointer flex-col items-center justify-center rounded-full px-[18px] py-1.5 transition",
                        on ? "bg-[var(--surface)] shadow-sm" : "hover:bg-[var(--surface)]/60"
                      )}
                    >
                      <span className={cn("whitespace-nowrap text-[13px] font-bold", on ? "text-[var(--fg)]" : "text-[var(--fg-muted)]")}>
                        {rd.name || `Round ${rd.round_number}`}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1 text-[10px] font-semibold" style={{ color: st.color }}>
                        <span className="size-[5px] rounded-full" style={{ background: st.color }} />
                        {st.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {roundInfo ? (
            <RoundBrief round={roundInfo} total={roundsData.rounds.length} advancing={advancingCount} isLive={currentRoundNum === liveRound} isLight={isLight} />
          ) : null}

          {/* categories */}
          {availableCategories.length > 0 && (
            <div className="flex gap-[7px] overflow-x-auto px-4 pb-1.5 sm:px-6 [scrollbar-width:none]">
              {["ALL", ...availableCategories].map((cat) => {
                const on = activeCategory === cat;
                const n = cat === "ALL" ? allNormalizedRows.length : categoryCounts[cat] ?? 0;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleSelectCategory(cat)}
                    className={cn(
                      "flex h-[30px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[11.5px] font-bold transition",
                      on
                        ? "border-[#FF6A2B] bg-[#FF6A2B]/15 text-[#EA580C] dark:text-[#FF6A2B]"
                        : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)]"
                    )}
                    style={on ? { color: RED } : undefined}
                  >
                    {cat}
                    <span className={cn("tabular-nums", on ? "opacity-85" : "text-[var(--fg-subtle)]")}>{n}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* search */}
          <div className="px-4 pb-2 pt-2 sm:px-6">
            <div
              className={cn(
                "flex h-[50px] items-center gap-2.5 rounded-2xl border pl-1.5 pr-2 transition shadow-sm",
                searchFocused
                  ? "border-[#FF6A2B]/65 bg-[var(--surface)] shadow-[0_0_14px_rgba(255,106,43,0.18)]"
                  : "border-[var(--border-strong)] bg-[var(--surface)]"
              )}
            >
              <span className={cn("grid size-[38px] shrink-0 place-items-center rounded-xl", searchFocused ? "bg-[#FF6A2B]/[0.14]" : "bg-[var(--surface-2)]")}>
                <Search className="size-4" strokeWidth={2.4} style={{ color: searchFocused ? RED : "var(--fg-muted)" }} />
              </span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                placeholder="Search name, email or ID"
                aria-label="Search contestants"
                autoComplete="off"
                className="min-w-0 flex-1 bg-transparent text-[14.5px] font-medium text-[var(--fg)] caret-[#FF6A2B] outline-none placeholder:text-[var(--fg-subtle)]"
              />
              {q.trim() ? (
                <>
                  <span
                    className="rounded-full bg-[var(--surface-2)] px-2 py-1 text-[11px] font-bold"
                    style={{ color: filtered.length ? "var(--fg-muted)" : RED }}
                  >
                    {filtered.length ? `${filtered.length} found` : "No match"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQ("")}
                    aria-label="Clear search"
                    className="grid size-[26px] cursor-pointer place-items-center rounded-full bg-[var(--surface-2)] text-[var(--fg)] hover:bg-[var(--border)]"
                  >
                    <X className="size-[13px]" strokeWidth={2.6} />
                  </button>
                </>
              ) : null}
            </div>
          </div>

          {/* your standing */}
          {userContestantRow ? (
            <div
              className="mx-4 mb-2.5 flex items-center justify-between gap-3 overflow-hidden rounded-2xl border border-emerald-500/35 bg-[var(--surface)] p-3 shadow-sm sm:mx-6"
              style={{
                backgroundImage: isLight
                  ? "linear-gradient(135deg, rgba(234,88,12,0.08), rgba(0,0,0,0.03))"
                  : "linear-gradient(135deg, rgba(255,106,43,0.20), rgba(255,255,255,0.04))",
              }}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-orange-500/40 bg-orange-500/15 text-base font-extrabold" style={{ ...DISPLAY, color: RED }}>
                  #{userContestantRow.rank ?? "—"}
                </span>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--fg)]">
                    <UserCheck className="size-[13px] text-[#FF6A2B]" /> Your Standing
                  </p>
                  <p className="truncate text-[11px] text-[var(--fg-muted)]">
                    {userContestantRow.name || user?.name || "You"} • {fmt(userContestantRow.points ?? userContestantRow.final_score)} pts • {fmt(userContestantRow.audience_votes)} votes
                  </p>
                </div>
              </div>
              <span className="flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold" style={{ color: okInk }}>
                <TrendingUp className="size-[13px]" /> Active
              </span>
            </div>
          ) : null}

          {/* ── content ── */}
          {loading && !rows.length ? (
            <div className="space-y-3.5 px-4 pb-6 pt-2 sm:px-6">
              <div className="h-[260px] animate-pulse rounded-[22px] bg-[var(--surface)]" />
              <div className="h-[300px] animate-pulse rounded-[22px] bg-[var(--surface)]" />
            </div>
          ) : roundUpcoming ? (
            <QualifiedList
              rows={(qualified || []).filter(
                (r: any) => !q.trim() || String(r.user_name || r.full_name || "").toLowerCase().includes(q.trim().toLowerCase())
              )}
              loading={qualified === null}
              roundName={roundInfo?.name || `Round ${currentRoundNum}`}
              isLight={isLight}
            />
          ) : !isScorePublic ? (
            isVotingOpen || isGalleryPublished ? (
              <div className="px-4 pb-6 sm:px-6">
                <div className="mb-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-center">
                  <p className="text-xs font-bold" style={{ color: goldInk }}>
                    {isVotingOpen
                      ? "Public Voting is Live — Leaderboard stays hidden until Admin publishes the official results."
                      : "Official category-wise leaderboard and winners will unlock once Admin publishes the results."}
                  </p>
                </div>
                <PublicSubmissionsGallery
                  compId={compId}
                  comp={activeComp || { _id: compId }}
                  user={user}
                  isParticipant={Boolean(userContestantRow)}
                  isVotingOpen={isVotingOpen}
                  activeRound={isMultiRound ? currentRoundNum : undefined}
                  hideLiveVotes={true}
                  votedSet={voted}
                  votingId={votingId}
                  onVote={handleGalleryVote}
                />
              </div>
            ) : (
              <Empty
                icon={<Lock className="size-7" style={{ color: goldInk }} />}
                title="Leaderboard is currently private"
                subtitle={
                  (activeComp as any)?.judge_scoring_enabled === false
                    ? "Public voting is in progress. The official category-wise leaderboard and winners will unlock once Admin publishes the results."
                    : "Judges are evaluating performances behind the scenes. Official rankings and scores will unlock once Admin turns Public Leaderboard ON."
                }
                action={compId ? { href: `/competitions/${compId}`, label: "View competition" } : undefined}
              />
            )
          ) : data.length === 0 ? (
            <Empty
              icon={<Trophy className="size-7" style={{ color: "var(--fg-muted)" }} />}
              title={q ? "No contestant matches search" : "No rankings available"}
              subtitle={q ? "Try searching with a different name." : "Scores will appear once judging or voting commences."}
              action={compId ? { href: `/competitions/${compId}`, label: "View competition" } : undefined}
            />
          ) : (
            <>
              {/* podium — only render winners pedestal once scores or votes > 0 (no blink on background refresh) */}
              {hasAnyPublicPoints && (
                <div className="mt-3.5">
                  <Podium3D first={top1} second={top2} third={top3} replayKey={`${compId}|${currentRoundNum}|${activeCategory}`} maxWidth={560} />
                </div>
              )}

              {/* spotlight — cleanly below pedestal (or cleanly spaced when no podium is rendered) */}
              <div
                className={cn(
                  "relative mb-3.5 flex flex-col items-center px-5 text-center",
                  isLight || !hasAnyPublicPoints ? "mt-5" : "-mt-12 sm:-mt-14"
                )}
              >
                {compId ? (
                  <Link
                    href={`/competitions/${compId}`}
                    className="text-[13px] font-bold underline underline-offset-2"
                    style={{ color: goldInk, textDecorationColor: goldInk }}
                  >
                    See how it works
                  </Link>
                ) : null}
                <h2
                  className="mt-2 text-[28px] font-extrabold leading-[1.12] tracking-[-0.6px] text-[var(--fg)] sm:text-[34px]"
                  style={{ ...DISPLAY, textShadow: isLight ? "none" : "0 0 8px rgba(0,0,0,0.6)" }}
                >
                  {prizeTitle}
                </h2>
                {isScorePublic &&
                ((activeComp as any)?.results_published ||
                  String((activeComp as any)?.result_status || "").toUpperCase() === "PUBLISHED") ? (
                  <p className="mt-1.5 inline-flex items-center justify-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    <Trophy className="size-[13px]" /> Official Results Published
                  </p>
                ) : timeLeft ? (
                  <p className="mt-1 flex items-center justify-center gap-1.5 text-[12.5px] font-medium text-[var(--fg-muted)]">
                    <Clock className="size-[13px]" />
                    {/ended/i.test(timeLeft) ? "Entries closed" : `Ends in: ${timeLeft}`}
                  </p>
                ) : null}
                {!isScorePublic && (
                  <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-semibold" style={{ color: goldInk }}>
                    <Sparkles className="size-3" /> Live Audience Standings · Judging in Progress
                  </span>
                )}
              </div>

              {/* standings table */}
              <div className="mt-2 border-t border-[var(--border)]">
                {scoreNote ? (
                  <p className="mx-4 mb-1 mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[11.5px] leading-4 text-[var(--fg-muted)] shadow-xs sm:mx-6">
                    <span className="font-bold text-[var(--fg)]">How it&apos;s scored · </span>
                    {scoreNote}
                  </p>
                ) : null}

                <div className="grid grid-cols-[44px_1fr_64px_70px] items-center border-b border-[var(--border)] px-4 py-2.5 text-[10.5px] font-bold tracking-[0.8px] text-[var(--fg-subtle)] sm:px-6">
                  <span className="text-center">RANK</span>
                  <span className="pl-2">USER</span>
                  <span className="pr-2.5 text-right">SCORE</span>
                  <span className="pr-1 text-right">VOTES</span>
                </div>

                <div className="pt-0.5">
                  {filtered.map((r: any, i) => {
                    const pid = pidOf(r);
                    const rankNum = r.rank ?? i + 1;
                    const uEmail = (user?.email || "").trim().toLowerCase();
                    const rEmail = (r.email || r.participant_id || "").trim().toLowerCase();
                    const isMe = Boolean(uEmail && rEmail && uEmail === rEmail);
                    const hasVoted = voted.has(pid) || voted.has(pid.toLowerCase());
                    const isPaidVoteRow = paidVoted.has(pid) || paidVoted.has(pid.toLowerCase());
                    const busy = votingId === pid;
                    const out = String(r.round_status || "").toUpperCase() === "ELIMINATED";
                    const advancing = isMultiRound && !out && !!r.is_advancing;
                    const cutoffAfter = advancing && !(filtered[i + 1] as any)?.is_advancing && i < filtered.length - 1;
                    return (
                      <React.Fragment key={pid + rankNum}>
                        <div
                          className={cn(
                            "grid grid-cols-[44px_1fr_64px_70px] items-center border-b border-[var(--border)] px-4 py-2.5 sm:px-6",
                            isMe && "bg-[#FF6A2B]/[0.08]",
                            out && "opacity-55"
                          )}
                        >
                          <div className="grid place-items-center">
                            {hasAnyPublicPoints && Number(r.final_score ?? r.points ?? r.judge_score ?? r.audience_votes ?? 0) > 0 && rankNum <= 3 ? (
                              <RankLaurel rank={rankNum} size={42} medal />
                            ) : (
                              <span className="grid size-[30px] place-items-center rounded-full border-[1.5px] border-[var(--border-strong)] bg-[var(--surface-2)] text-[12.5px] font-bold text-[var(--fg)]">
                                {hasAnyPublicPoints && Number(r.final_score ?? r.points ?? r.judge_score ?? r.audience_votes ?? 0) > 0 ? rankNum : "—"}
                              </span>
                            )}
                          </div>

                          <div className="flex min-w-0 items-center gap-2.5 pl-2">
                            <Avatar row={r} size={38} ring={RING[i % RING.length]} />
                            <div className="min-w-0">
                              <p className="flex items-start gap-1 text-[13.5px] font-bold leading-[18px] text-[var(--fg)]">
                                <span className="break-words">{r.name || "Contestant"}</span>
                                {isMe ? (
                                  <span className="mt-px shrink-0 rounded px-1.5 text-[9.5px] font-extrabold leading-4 text-white" style={{ background: RED }}>
                                    YOU
                                  </span>
                                ) : null}
                                {(r.is_verified || r.verified_badge) && (
                                  <span className="mt-[3px] shrink-0">
                                    <VerifiedBadge size="xs" />
                                  </span>
                                )}
                              </p>
                              {r.category ? <p className="mt-px text-[10.5px] font-medium text-[var(--fg-subtle)]">{r.category}</p> : null}
                              {advancing || out ? (
                                <span
                                  className="mt-1 inline-flex h-[18px] items-center gap-[3px] rounded-full px-[7px] text-[10px] font-bold"
                                  style={{
                                    background: advancing ? "rgba(34,197,94,0.14)" : "var(--surface-2)",
                                    color: advancing ? okInk : "var(--fg-muted)",
                                  }}
                                >
                                  {advancing ? <ArrowUpRight className="size-[10px]" strokeWidth={3} /> : null}
                                  {advancing ? (roundInfo?.is_final_round ? "Winner zone" : "Qualifies") : "Eliminated"}
                                </span>
                              ) : null}
                            </div>
                          </div>

                          <span className="pr-2.5 text-right text-[13.5px] font-extrabold tabular-nums text-[var(--fg)]">
                            {fmt(r.points ?? r.final_score)}
                          </span>

                          <div className="flex justify-end pr-1">
                            {isMe || !canVote ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-2.5 py-[3px] text-[11.5px] font-bold text-[var(--fg-muted)]">
                                <Heart className="size-3" /> {fmt(r.audience_votes)}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleVote(r)}
                                disabled={busy || (hasVoted && isPaidVoteRow)}
                                title={
                                  hasVoted && !isPaidVoteRow
                                    ? "Click to remove your vote"
                                    : hasVoted
                                    ? "Vote recorded"
                                    : `Vote for ${r.name || "contestant"}`
                                }
                                aria-label={
                                  hasVoted && !isPaidVoteRow
                                    ? `Remove vote for ${r.name || "contestant"}`
                                    : `Vote for ${r.name || "contestant"}`
                                }
                                className={cn(
                                  "group inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-[3px] text-[11.5px] font-bold transition active:scale-90",
                                  hasVoted && !isPaidVoteRow
                                    ? "border-[#FF6A2B] bg-[#FF6A2B]/15 text-[#FF6A2B] hover:border-white/30 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black"
                                    : hasVoted
                                    ? "cursor-default border-[#FF6A2B] bg-[#FF6A2B]/15 text-[#FF6A2B]"
                                    : "border-emerald-500/35 bg-emerald-500/[0.12] hover:bg-emerald-500/20"
                                )}
                                style={!hasVoted ? { color: okInk } : undefined}
                              >
                                {busy ? (
                                  <Loader2 className="size-3 animate-spin" />
                                ) : (
                                  <Heart
                                    className={cn(
                                      "size-3 transition-colors",
                                      hasVoted && "fill-[#FF6A2B] group-hover:fill-none"
                                    )}
                                  />
                                )}
                                {fmt(r.audience_votes)}
                              </button>
                            )}
                          </div>
                        </div>
                        {cutoffAfter ? (
                          <div className="flex items-center gap-2 px-4 py-2 sm:px-6">
                            <span className="h-px flex-1 bg-emerald-500/35" />
                            <span className="text-[10px] font-bold tracking-[1.4px]" style={{ color: okInk }}>
                              {advancingCount ? `TOP ${advancingCount} ADVANCE` : "QUALIFYING CUTOFF"}
                            </span>
                            <span className="h-px flex-1 bg-emerald-500/35" />
                          </div>
                        ) : null}
                      </React.Fragment>
                    );
                  })}
                </div>

                {hasMore && !q.trim() ? (
                  <div className="mt-4 flex justify-center">
                    <button
                      type="button"
                      onClick={handleLoadMore}
                      disabled={loadingMore}
                      className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-5 py-2.5 text-xs font-bold text-[var(--fg)] shadow-xs transition hover:bg-[var(--surface-2)] disabled:opacity-60"
                    >
                      {loadingMore ? <Loader2 className="size-3.5 animate-spin" /> : null}
                      {loadingMore ? "Loading…" : `Load more (${rows.length} of ${totalRows})`}
                    </button>
                  </div>
                ) : null}
              </div>
            </>
          )}

          {/* way out */}
          {compId ? (
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 px-4 pb-7 pt-5 text-[12.5px] font-bold">
              <Link href={`/competitions/${compId}`} className="text-[var(--fg-muted)] transition hover:text-[var(--fg)]">Competition overview</Link>
              <Link href={`/leaderboard?competition=${compId}`} className="transition hover:opacity-80" style={{ color: RED }}>
                Official Leaderboard →
              </Link>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/* ── rounds ──────────────────────────────────────────────────────────────── */

const roundTone = (status?: string, isLight?: boolean) => {
  const s = String(status || "").toUpperCase();
  if (s === "ACTIVE") return { label: "Live", color: RED };
  if (s === "COMPLETED") return { label: "Done", color: isLight ? "#15803d" : OK };
  return { label: "Upcoming", color: isLight ? "#6b5546" : MUTED };
};

const shortDate = (d?: string | null) => {
  if (!d) return null;
  const t = new Date(d);
  return Number.isFinite(t.getTime()) ? t.toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : null;
};

function RoundBrief({ round, total, advancing, isLive, isLight }: { round: any; total: number; advancing: number | null; isLive: boolean; isLight: boolean }) {
  const t = roundTone(round.status, isLight);
  const dates = [shortDate(round.start_date), shortDate(round.end_date)].filter(Boolean).join(" – ");
  const count = round.qualified_contestant_count ?? round.qualified_contestants_count;
  const facts = [`Round ${round.round_number} of ${total}`, count != null ? `${count} in this round` : null, dates || null].filter(Boolean);
  return (
    <div className="mx-4 mb-3 flex gap-3 rounded-[18px] border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-xs sm:mx-6">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl" style={{ background: t.color + "1F" }}>
        {round.is_final_round ? <Trophy className="size-4" style={{ color: t.color }} /> : <Flag className="size-4" style={{ color: t.color }} />}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-bold text-[var(--fg)]">{round.name || `Round ${round.round_number}`}</p>
        <p className="mt-0.5 text-[11.5px] text-[var(--fg-muted)]">{facts.join(" · ")}</p>
        {round.description ? <p className="mt-1.5 text-xs leading-[17px] text-[var(--fg-muted)]">{round.description}</p> : null}
        <p className="mt-1.5 text-[11.5px] font-semibold" style={{ color: round.is_final_round ? (isLight ? "#b45309" : GOLD) : (isLight ? "#15803d" : OK) }}>
          {round.is_final_round
            ? "Final round — this decides the winners"
            : advancing
            ? `Top ${advancing} advance to the next round`
            : "Qualifiers are picked when this round closes"}
        </p>
        {!isLive && String(round.status).toUpperCase() !== "UPCOMING" ? (
          <p className="mt-1 text-[11px] text-[var(--fg-subtle)]">Votes now count towards the live round.</p>
        ) : null}
      </div>
    </div>
  );
}

function QualifiedList({ rows, loading, roundName, isLight }: { rows: any[]; loading: boolean; roundName: string; isLight: boolean }) {
  if (loading) {
    return (
      <div className="space-y-2.5 px-4 pb-6 pt-2 sm:px-6">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[60px] animate-pulse rounded-2xl bg-[var(--surface)]" />
        ))}
      </div>
    );
  }
  if (!rows.length) {
    return <Empty icon={<Lock className="size-7" style={{ color: "var(--fg-muted)" }} />} title={`${roundName} hasn't started`} subtitle="Qualifiers are announced when the previous round closes." />;
  }
  const okInk = isLight ? "#15803d" : OK;
  return (
    <div className="px-4 pb-4 pt-2 sm:px-6">
      <div className="mb-3 flex items-baseline justify-between">
        <p className="text-[17px] font-bold text-[var(--fg)]">Qualified for {roundName}</p>
        <p className="text-xs font-semibold text-[var(--fg-muted)]">{rows.length}</p>
      </div>
      <div className="space-y-2">
        {rows.map((r: any, i) => (
          <div key={r.registration_id || r.user_email || i} className="flex items-center gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2.5 shadow-xs">
            <span className="w-[22px] text-center text-xs font-extrabold text-[var(--fg-muted)]">{i + 1}</span>
            <Avatar row={{ profile_photo: r.profile_photo || r.avatar, rank: i } as any} size={38} />
            <div className="min-w-0 flex-1">
              <p className="flex items-start gap-1 text-[13.5px] font-bold leading-[18px] text-[var(--fg)]">
                <span className="break-words">{r.user_name || r.full_name || "Contestant"}</span>
                {(r.is_verified || r.verified_badge) && (
                  <span className="mt-[3px] shrink-0">
                    <VerifiedBadge size="xs" />
                  </span>
                )}
              </p>
              {r.category ? <p className="mt-px text-[10.5px] text-[var(--fg-subtle)]">{r.category}</p> : null}
            </div>
            <span className="inline-flex h-[18px] items-center gap-[3px] rounded-full px-[7px] text-[10px] font-bold" style={{ background: "rgba(34,197,94,0.14)", color: okInk }}>
              <Check className="size-[10px]" strokeWidth={3} /> Qualified
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Empty({
  icon,
  title,
  subtitle,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="mx-4 my-6 flex flex-col items-center rounded-[22px] border border-dashed border-[var(--border-strong)] bg-[var(--surface)]/60 px-6 py-14 text-center sm:mx-6">
      <span className="grid size-14 place-items-center rounded-full bg-[var(--surface-2)]">{icon}</span>
      <p className="mt-4 text-lg font-bold text-[var(--fg)]">{title}</p>
      <p className="mt-1 max-w-sm text-[13px] text-[var(--fg-muted)]">{subtitle}</p>
      {action ? (
        <Link href={action.href} className="mt-5 rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-5 py-2.5 text-xs font-semibold text-[var(--fg)] transition hover:bg-[var(--border)]">
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}
