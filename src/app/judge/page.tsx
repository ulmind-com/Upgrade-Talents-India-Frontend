"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Poppins } from "next/font/google";
import { useEffect, useState, useMemo, useCallback, useRef, Fragment } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Gavel, ShieldCheck, CheckCircle2, AlertCircle, Clock, Search,
  Lock, Unlock, ChevronRight, Award, Trophy, Star, ExternalLink,
  Save, SkipForward, LogOut, ArrowLeft, RefreshCw, Send, Check,
  Play, Music, Video, User, FileText, Crown, Sparkles, MessageSquare,
  Flame, Filter, ChevronLeft, Radio, Layers, Minus, Plus, ChevronUp, ChevronDown,
  X, Heart, ArrowUpRight, Users
} from "lucide-react";
import {
  judgeCompetitionsApi,
  publicApi,
  tokenStore,
  type JudgeCompetition,
  type JudgeContestant,
  type JudgingCriterion,
  type JudgeScoreboardResponse
} from "@/lib/api";
import { useAuth, useTheme } from "@/components/motion/Providers";
import { Badge, Button, Spotlights } from "@/components/ui/Primitives";
import { cn, imageFor, formatEventDate } from "@/lib/utils";
import { getCompetitionLifecycle } from "@/lib/competition-lifecycle";
import VerifiedBadge from "@/components/ui/VerifiedBadge";
import { useRealtimeSubscription } from "@/lib/realtime";
import { Podium3D, RankLaurel, type PodiumContestant } from "@/components/events/Podium3D";

const poppins = Poppins({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-lb-display", display: "swap" });
const DISPLAY: React.CSSProperties = { fontFamily: "var(--font-lb-display), 'Inter', system-ui, sans-serif" };
const LB_RED = "#FF385C";
const LB_GOLD = "#F5C542";
const LB_OK = "#22C55E";
const LB_RING = ["#06B6D4", "#EC4899", "#F59E0B", "#A855F7", "#3B82F6", "#10B981", "#F97316"];

const EASE = [0.16, 1, 0.3, 1] as const;

function getYouTubeEmbedUrl(url?: string): string | null {
  if (!url) return null;
  const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
  return match ? `https://www.youtube.com/embed/${match[1]}` : null;
}

function isAudio(url?: string): boolean {
  if (!url) return false;
  return /\.(mp3|wav|wave|aac|ogg|oga|m4a|flac|opus|amr|awb|wma|aiff|aif|caf|weba|mka)(\?.*)?$/i.test(url) || url.includes("/audio/") || url.includes("format=mp3");
}

export default function JudgeDashboardPage() {
  const router = useRouter();
  const { user, loading: authLoading, logout } = useAuth();
  const { theme } = useTheme();
  const isLight = theme === "light";

  const [competitions, setCompetitions] = useState<JudgeCompetition[]>([]);
  const [selectedComp, setSelectedComp] = useState<JudgeCompetition | null>(null);
  const [roundsData, setRoundsData] = useState<any | null>(null);
  const [selectedRound, setSelectedRound] = useState<number>(1);
  const selectedRoundRef = useRef<number>(1);
  selectedRoundRef.current = selectedRound;
  const [contestants, setContestants] = useState<JudgeContestant[]>([]);
  const [roundLeaderboard, setRoundLeaderboard] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [contestantsLoading, setContestantsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isAuthError, setIsAuthError] = useState(false);

  // Filter & Search
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "pending" | "scored" | "present">("present");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");

  // View Mode: Evaluation vs Live Scoreboard (1st, 2nd, 3rd)
  const [activeTab, setActiveTab] = useState<"evaluate" | "scoreboard">("evaluate");
  const [scoreboardSearch, setScoreboardSearch] = useState("");
  const [expandedJudgeRow, setExpandedJudgeRow] = useState<string | null>(null);

  // Live Stage State for Active On-Stage Performer
  const [stageCard, setStageCard] = useState<any | null>(null);

  // Scoring Drawer / Selected Contestant
  const [activeContestant, setActiveContestant] = useState<JudgeContestant | null>(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [comments, setComments] = useState("");
  const [savingDraft, setSavingDraft] = useState(false);
  const [submittingScore, setSubmittingScore] = useState(false);
  const [scoreNotice, setScoreNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  // Session PIN Modal
  const [showPinModal, setShowPinModal] = useState(false);
  const [sessionPin, setSessionPin] = useState("");
  const [pinVerifying, setPinVerifying] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinVerified, setPinVerified] = useState(false);

  // COI Skip Modal
  const [showCoiModal, setShowCoiModal] = useState(false);
  const [coiReason, setCoiReason] = useState("");
  const [skipping, setSkipping] = useState(false);

  // Responsive: desktop shows the scoring panel as a side column; mobile/tablet
  // renders it inline directly under the selected contestant card (no long scroll).
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // On mobile/stage, scroll the active scoring panel into view
  const mobilePanelRef = useRef<HTMLDivElement | null>(null);
  const stageHeroRef = useRef<HTMLDivElement | null>(null);
  const stagePanelRef = useRef<HTMLDivElement | null>(null);

  // Check if active contestant is the live performer currently on stage
  const isStagePerformerActive = useMemo(() => {
    if (!stageCard?.has_active_performer || !stageCard?.current_performer || !activeContestant) {
      return false;
    }
    const p = stageCard.current_performer;
    const pEmail = (p.user_email || "").toLowerCase().trim();
    const pSubId = String(p.submission_id || "").trim();
    const cEmail = (activeContestant.user_email || "").toLowerCase().trim();
    const cId = String(activeContestant._id || "").trim();

    return Boolean(
      (pSubId && cId === pSubId) ||
      (pEmail && cEmail === pEmail) ||
      (activeContestant as any).on_stage ||
      (activeContestant as any).is_current_performer
    );
  }, [stageCard, activeContestant]);

  useEffect(() => {
    if (!activeContestant) return;
    if (isStagePerformerActive) {
      const id = window.setTimeout(() => {
        stageHeroRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 70);
      return () => window.clearTimeout(id);
    } else if (!isDesktop && mobilePanelRef.current) {
      const id = window.setTimeout(() => {
        mobilePanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 70);
      return () => window.clearTimeout(id);
    }
  }, [activeContestant?._id, isStagePerformerActive, isDesktop]);

  // Authentication check
  useEffect(() => {
    if (!tokenStore.get()) {
      router.replace("/judge/login");
    }
  }, [router]);

  // Load assigned competitions
  const loadCompetitions = async (retries = 2) => {
    setLoading(true);
    setError(null);
    setIsAuthError(false);
    try {
      const comps = await judgeCompetitionsApi.listAssigned();
      const list = Array.isArray(comps) ? comps : [];
      setCompetitions(list);
      if (list.length > 0 && !selectedComp) {
        setSelectedComp(list[0]);
      }
    } catch (err: any) {
      console.warn("Judge portal loadCompetitions warning:", err);
      const isTimeout =
        err?.status === 0 ||
        err?.status === 408 ||
        String(err?.message || "").toLowerCase().includes("too long") ||
        String(err?.message || "").toLowerCase().includes("timeout") ||
        String(err?.message || "").toLowerCase().includes("network");

      if (retries > 0 && isTimeout) {
        // Auto-retry once or twice in case backend is spinning up on cold start
        setTimeout(() => loadCompetitions(retries - 1), 2000);
        return;
      }

      if (err?.status === 401 || err?.status === 403) {
        setError(err?.message || "Access restricted. Please log in with your verified Judge account.");
        setIsAuthError(true);
      } else {
        setError(err?.message || "Failed to load assigned competitions.");
        setIsAuthError(false);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCompetitions();
  }, []);

  // Load contestants & enrich with contestant names/avatars and parsed submission files
  const loadContestantsForComp = useCallback(async (compId: string, roundNum?: number) => {
    setContestantsLoading(true);
    try {
      const activeR = roundNum ?? selectedRoundRef.current ?? 1;
      const [data, judgeLb, lb] = await Promise.all([
        judgeCompetitionsApi.listContestants(compId, { round_number: activeR }),
        judgeCompetitionsApi.roundLeaderboard(compId, activeR).catch(() => null),
        activeR > 1
          ? publicApi.roundLeaderboard(compId, activeR).catch(() => ({ leaderboard: [] }))
          : publicApi.leaderboard(compId).catch(() => ({ leaderboard: [] })),
      ]);

      setRoundLeaderboard(judgeLb || (Array.isArray(lb?.leaderboard) && lb.leaderboard.length ? lb : null));

      const lbRows = Array.isArray(judgeLb?.leaderboard) && judgeLb.leaderboard.length
        ? judgeLb.leaderboard
        : Array.isArray(lb?.leaderboard)
        ? lb.leaderboard
        : [];
      const userMap = new Map<string, { name?: string; profile_photo?: string }>();
      const qualifiedEmailSet = new Set<string>();
      const qualifiedIdSet = new Set<string>();

      for (const r of lbRows) {
        const em = (r.email || r.participant_id || r.user_email || "").toLowerCase().trim();
        if (em) {
          userMap.set(em, { name: r.name, profile_photo: r.profile_photo });
          qualifiedEmailSet.add(em);
        }
        const rid = String(r.registration_id || r._id || "").trim();
        if (rid) {
          qualifiedIdSet.add(rid);
        }
      }

      const rawList = Array.isArray(data) ? data : [];

      // If active round is greater than 1 (Semi-Final, Grand Finale, etc.),
      // strictly filter so only qualified finalists appear.
      // Non-qualifiers or eliminated contestants from earlier rounds MUST NOT appear.
      let eligibleList = rawList;
      if (activeR > 1) {
        eligibleList = rawList.filter((c: any) => {
          if (c.round_status === "ELIMINATED") return false;
          const em = (c.user_email || "").toLowerCase().trim();
          const rid = String(c.registration_id || c._id || "").trim();
          if (qualifiedEmailSet.size > 0 || qualifiedIdSet.size > 0) {
            return qualifiedEmailSet.has(em) || qualifiedIdSet.has(rid);
          }
          if (Array.isArray(c.qualified_rounds)) {
            return c.qualified_rounds.includes(activeR);
          }
          return true;
        });
      }

      const enriched: JudgeContestant[] = eligibleList.map((c: any) => {
        const em = (c.user_email || "").toLowerCase().trim();
        const info = userMap.get(em);

        const rawFiles = c.files && typeof c.files === "object" ? c.files : {};
        const parsedFiles = Object.entries(rawFiles).map(([k, v]) => ({ label: k, url: String(v) }));
        const primaryUrl = c.submission_url || parsedFiles[0]?.url || "";

        const emailName = em
          ? em.split("@")[0].replace(/[._-]/g, " ").replace(/\b\w/g, (l: string) => l.toUpperCase())
          : "Contestant";
        const finalName = c.user_name || info?.name || emailName;
        const regRef = c.registration_reference || c.registration_number || c.reg_no || "";
        const userPhone = c.user_phone || c.phone || "";

        const isPresent = Boolean(c.is_present || c.attendance_status === "PRESENT");
        const attStat = c.attendance_status || (isPresent ? "PRESENT" : "ABSENT");

        return {
          ...c,
          category: c.category || (info as any)?.category,
          is_present: isPresent,
          attendance_status: attStat,
          attended_at: c.attended_at,
          user_name: finalName,
          profile_photo: c.profile_photo || info?.profile_photo || "",
          submission_url: primaryUrl,
          parsed_files: parsedFiles,
          registration_reference: regRef,
          registration_number: regRef,
          user_phone: userPhone,
        };
      });

      // Contestant list sourced directly from official judge registration & attendance records
      setContestants(enriched);
    } catch (err: any) {
      if (err?.message?.includes("PIN")) {
        setShowPinModal(true);
      }
    } finally {
      setContestantsLoading(false);
    }
  }, []);

  // Live scoreboard (1st, 2nd, 3rd standings) combining all judges' scores + category/group filtering
  const scoreboardData = useMemo(() => {
    if (!selectedComp) return null;

    const judgeLbRows: any[] = Array.isArray(roundLeaderboard?.leaderboard)
      ? roundLeaderboard.leaderboard
      : [];

    const lbByEmail = new Map<string, any>();
    const lbByRegId = new Map<string, any>();
    for (const row of judgeLbRows) {
      const em = String(row.user_email || row.email || row.participant_id || "").trim().toLowerCase();
      if (em) lbByEmail.set(em, row);
      const rid = String(row.registration_id || "").trim();
      if (rid) lbByRegId.set(rid, row);
    }

    const currentJudgeEmail = String(user?.email || "").trim().toLowerCase();

    // Merge official judge/round leaderboard rows with local contestant state
    const mergedMap = new Map<string, any>();

    for (const c of contestants) {
      const em = String(c.user_email || "").trim().toLowerCase();
      const rid = String((c as any).registration_id || c._id || "").trim();
      const key = em || rid || String(c._id);
      const lbMatch = (em && lbByEmail.get(em)) || (rid && lbByRegId.get(rid)) || null;

      const judgeDetailsRaw: any[] = Array.isArray(lbMatch?.judge_details) ? [...lbMatch.judge_details] : [];
      const hasMyLocalScore = Boolean(c.is_scored || c.has_scored || (c.my_score != null && c.my_score >= 0 && (c.status === "Scored" || c.is_locked)));
      const myLocalScore = c.my_score ?? c.total_score ?? null;

      // Reflect an immediately submitted local score before backend roundLeaderboard catch-up
      if (
        currentJudgeEmail &&
        hasMyLocalScore &&
        myLocalScore != null &&
        !judgeDetailsRaw.some((j) => String(j.judge_email || "").trim().toLowerCase() === currentJudgeEmail)
      ) {
        judgeDetailsRaw.push({
          judge_email: user?.email || currentJudgeEmail,
          judge_name: user?.name || (user as any)?.full_name || "You",
          total_score: Number(myLocalScore),
          scores: c.my_scores || {},
          comments: c.my_comments || "",
        });
      }

      const avgFromDetails =
        judgeDetailsRaw.length > 0
          ? Math.round((judgeDetailsRaw.reduce((acc, j) => acc + Number(j.total_score || 0), 0) / judgeDetailsRaw.length) * 100) / 100
          : null;

      const judgeAvg =
        avgFromDetails ??
        (lbMatch?.judge_score != null && Number(lbMatch.judge_score) > 0
          ? Number(lbMatch.judge_score)
          : hasMyLocalScore && myLocalScore != null
          ? Number(myLocalScore)
          : 0);

      const audienceVotes = Number(lbMatch?.audience_votes ?? lbMatch?.raw_audience_votes ?? 0);
      const rawFinal = lbMatch?.final_score ?? lbMatch?.points ?? lbMatch?.total_score;
      const effectivePoints =
        rawFinal != null && Number(rawFinal) > 0
          ? Number(rawFinal)
          : judgeAvg > 0
          ? judgeAvg
          : hasMyLocalScore && myLocalScore != null
          ? Number(myLocalScore)
          : audienceVotes;

      const isScoredAny = Boolean(
        hasMyLocalScore || judgeDetailsRaw.length > 0 || effectivePoints > 0
      );

      mergedMap.set(key, {
        ...c,
        name: lbMatch?.name || c.user_name || "Contestant",
        user_name: c.user_name || lbMatch?.name || "Contestant",
        email: em || lbMatch?.email || "",
        participant_id: lbMatch?.participant_id || em || rid || c._id,
        profile_photo: c.profile_photo || lbMatch?.profile_photo || lbMatch?.avatar || "",
        category: String(c.category || lbMatch?.category || (selectedComp as any)?.category || "General").trim() || "General",
        registration_reference: c.registration_reference || lbMatch?.registration_reference || "",
        judge_details: judgeDetailsRaw,
        judge_score: judgeAvg,
        audience_votes: audienceVotes,
        final_score: effectivePoints,
        points: effectivePoints,
        ranking_mode: lbMatch?.ranking_mode,
        judge_weight: lbMatch?.judge_weight,
        audience_weight: lbMatch?.audience_weight,
        is_advancing: lbMatch?.is_advancing,
        round_status: lbMatch?.round_status || (c as any).round_status,
        is_scored_any: isScoredAny,
      });
    }

    // Include any participant present in roundLeaderboard that wasn't in filtered `contestants`
    for (const row of judgeLbRows) {
      const em = String(row.user_email || row.email || row.participant_id || "").trim().toLowerCase();
      const rid = String(row.registration_id || "").trim();
      const key = em || rid;
      if (!key || mergedMap.has(key)) continue;

      const judgeDetailsRaw: any[] = Array.isArray(row.judge_details) ? row.judge_details : [];
      const judgeAvg = Number(row.judge_score ?? row.raw_judge_score ?? 0);
      const audienceVotes = Number(row.audience_votes ?? row.raw_audience_votes ?? 0);
      const effectivePoints = Number(row.final_score ?? row.points ?? row.total_score ?? (judgeAvg || audienceVotes));
      const myEntry = currentJudgeEmail
        ? judgeDetailsRaw.find((j) => String(j.judge_email || "").trim().toLowerCase() === currentJudgeEmail)
        : null;

      mergedMap.set(key, {
        _id: rid || em,
        competition_id: selectedComp._id,
        user_email: em,
        email: em,
        user_name: row.name || "Contestant",
        name: row.name || "Contestant",
        participant_id: row.participant_id || em,
        profile_photo: row.profile_photo || row.avatar || "",
        status: myEntry ? "Scored" : "Registered",
        category: String(row.category || (selectedComp as any)?.category || "General").trim() || "General",
        registration_reference: row.registration_reference || "",
        is_verified: Boolean(row.is_verified || row.verified_badge),
        verified_badge: Boolean(row.is_verified || row.verified_badge),
        is_present: Boolean(row.is_present),
        attendance_status: row.attendance_status || (row.is_present ? "PRESENT" : "ABSENT"),
        is_scored: Boolean(myEntry),
        has_scored: Boolean(myEntry),
        my_score: myEntry ? Number(myEntry.total_score) : null,
        my_scores: myEntry?.scores || {},
        my_comments: myEntry?.comments || "",
        judge_details: judgeDetailsRaw,
        judge_score: judgeAvg,
        audience_votes: audienceVotes,
        final_score: effectivePoints,
        points: effectivePoints,
        ranking_mode: row.ranking_mode,
        judge_weight: row.judge_weight,
        audience_weight: row.audience_weight,
        is_advancing: row.is_advancing,
        round_status: row.round_status,
        is_scored_any: Boolean(judgeDetailsRaw.length > 0 || effectivePoints > 0),
        _leaderboardOnly: true,
      });
    }

    const allMerged = Array.from(mergedMap.values());

    // Collect every category across competition config, backend categories, and participants
    const catSet = new Set<string>();
    const backendCats = Array.isArray(roundLeaderboard?.categories) ? roundLeaderboard.categories : [];
    for (const cName of backendCats) {
      if (cName && String(cName).trim()) catSet.add(String(cName).trim());
    }
    const compCats = (selectedComp as any)?.categories;
    if (Array.isArray(compCats)) {
      for (const cObj of compCats) {
        const nm = typeof cObj === "string" ? cObj : cObj?.name;
        if (nm && String(nm).trim()) catSet.add(String(nm).trim());
      }
    }
    for (const item of allMerged) {
      if (item.category && String(item.category).trim()) catSet.add(String(item.category).trim());
    }
    const scoreboardCategories = Array.from(catSet);

    const categoryCounts: Record<string, number> = {};
    for (const cat of scoreboardCategories) {
      const cClean = cat.trim().toLowerCase();
      categoryCounts[cat] = allMerged.filter((r) => (r.category || "").trim().toLowerCase() === cClean).length;
    }

    // Scope by selectedCategory ("ALL" or specific category like Junior / Sub-Junior / Group)
    const activeCatClean = selectedCategory.trim().toLowerCase();
    const scopedPool =
      selectedCategory === "ALL"
        ? allMerged
        : allMerged.filter((r) => (r.category || "").trim().toLowerCase() === activeCatClean);

    const scoredList: any[] = [];
    const pendingList: any[] = [];
    for (const r of scopedPool) {
      if (r.is_scored_any) {
        scoredList.push(r);
      } else {
        pendingList.push(r);
      }
    }

    scoredList.sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.judge_score !== a.judge_score) return b.judge_score - a.judge_score;
      if (b.audience_votes !== a.audience_votes) return b.audience_votes - a.audience_votes;
      return String(a.user_name || "").localeCompare(String(b.user_name || ""));
    });
    pendingList.sort((a, b) => String(a.user_name || "").localeCompare(String(b.user_name || "")));

    // Rank strictly within the selected group (supporting ties nicely for 1st, 2nd, 3rd)
    const rankedScored: any[] = [];
    scoredList.forEach((item, idx) => {
      const prev = idx > 0 ? rankedScored[idx - 1] : null;
      const sameScore =
        prev &&
        prev.points === item.points &&
        prev.judge_score === item.judge_score &&
        prev.audience_votes === item.audience_votes;
      const rank = sameScore ? prev.rank : idx + 1;
      rankedScored.push({ ...item, rank });
    });

    const standings: any[] = [
      ...rankedScored,
      ...pendingList.map((item) => ({ ...item, rank: null })),
    ];

    const sq = scoreboardSearch.trim().toLowerCase();
    const filteredStandings = sq
      ? standings.filter(
          (r) =>
            String(r.name || r.user_name || "").toLowerCase().includes(sq) ||
            String(r.email || r.user_email || "").toLowerCase().includes(sq) ||
            String(r.registration_reference || "").toLowerCase().includes(sq) ||
            String(r.category || "").toLowerCase().includes(sq)
        )
      : standings;

    const toPodiumContestant = (r: any): PodiumContestant | null => {
      if (!r) return null;
      return {
        rank: r.rank ?? undefined,
        name: r.name || r.user_name || "Contestant",
        participant_id: r.participant_id || r.email || String(r._id),
        email: r.email || r.user_email,
        profile_photo: r.profile_photo,
        audience_votes: r.audience_votes ?? 0,
        judge_score: r.judge_score ?? 0,
        final_score: r.final_score ?? r.points ?? 0,
        points: r.points ?? r.final_score ?? 0,
        category: r.category,
        is_verified: Boolean(r.is_verified || r.verified_badge),
        verified_badge: Boolean(r.verified_badge || r.is_verified),
      };
    };

    const top1Row = rankedScored[0] || null;
    const top2Row = rankedScored[1] || null;
    const top3Row = rankedScored[2] || null;

    const firstRow = allMerged[0];
    const mode = String(firstRow?.ranking_mode || "").toUpperCase();
    let scoreNote: string | null = null;
    if (mode === "COMBINED_AUDIENCE_AND_JUDGES") {
      const pct = (w: any) => {
        const n = Number(w) || 0;
        return Math.round(n <= 1 ? n * 100 : n);
      };
      let a = pct(firstRow?.audience_weight);
      let j = pct(firstRow?.judge_weight);
      if (!a && !j) a = j = 50;
      scoreNote = `SCORE out of 100 — judges ${j}% + audience ${a}%. Group rankings recalculate live per category.`;
    } else if (mode === "AUDIENCE_VOTING_ONLY") {
      scoreNote = "SCORE comes from audience votes. Switching category shows group winners & points.";
    } else if (mode === "JUDGES_SCORE_ONLY") {
      scoreNote = "SCORE reflects judges' awarded marks — switching category ranks 1st, 2nd, 3rd inside that group.";
    }

    return {
      competition_id: selectedComp._id,
      competition_title: selectedComp.title || "Competition",
      total_contestants: scopedPool.length,
      all_total_contestants: allMerged.length,
      scored_count: rankedScored.length,
      pending_count: pendingList.length,
      criteria: selectedComp.judging_criteria || [],
      categories: scoreboardCategories,
      categoryCounts,
      scoreNote,
      podium: {
        first: top1Row,
        second: top2Row,
        third: top3Row,
      },
      podiumProps: {
        first: toPodiumContestant(top1Row),
        second: toPodiumContestant(top2Row),
        third: toPodiumContestant(top3Row),
      },
      standings,
      filteredStandings,
    };
  }, [contestants, roundLeaderboard, selectedComp, selectedCategory, scoreboardSearch, user]);

  // Load real-time stage card for active on-stage performer
  const loadStagePerformer = useCallback(async (compId: string) => {
    try {
      const data = await judgeCompetitionsApi.currentPerformer(compId);
      setStageCard(data);
    } catch {
      // Ignored
    }
  }, []);

  // Real-time live stage, score, and competition updates
  useRealtimeSubscription(
    selectedComp?._id
      ? [`competition:${selectedComp._id}`, "admin:competitions", "global"]
      : ["global"],
    useCallback((evt) => {
      if (!selectedComp?._id) return;
      const data = evt.data || {};
      const targetCid = String(data.competition_id || evt.channel?.replace("competition:", "") || "");
      if (targetCid && targetCid !== String(selectedComp._id)) {
        return;
      }
      // Always refresh live stage performer
      loadStagePerformer(selectedComp._id);
      // Refresh contestants and standings in background
      loadContestantsForComp(selectedComp._id, selectedRound);
    }, [selectedComp?._id, selectedRound, loadStagePerformer, loadContestantsForComp]),
    6000
  );

  const handleScoreLivePerformer = (performer: any) => {
    if (!performer) return;
    setActiveTab("evaluate");

    const pEmail = (performer.user_email || "").toLowerCase().trim();
    const pSubId = String(performer.submission_id || "").trim();

    const found = contestants.find(
      (c) =>
        (pSubId && c._id === pSubId) ||
        (pEmail && (c.user_email || "").toLowerCase().trim() === pEmail)
    );

    if (found) {
      if (activeContestant?._id === found._id) {
        // Toggle close if already open
        setActiveContestant(null);
      } else {
        setActiveContestant(found);
      }
    } else {
      const liveC: JudgeContestant = {
        _id: pSubId || `stage_${pEmail}`,
        competition_id: selectedComp?._id || "",
        user_email: pEmail,
        user_name: performer.user_name || pEmail,
        profile_photo: performer.user_photo || performer.avatar || "",
        status: "Submitted",
        submission_url: performer.submission_url || "",
        parsed_files: performer.files ? Object.entries(performer.files).map(([k, v]) => ({ label: k, url: String(v) })) : [],
        registration_reference: performer.registration_reference || "",
        registration_number: performer.registration_reference || "",
        category: performer.category || "",
        is_present: true,
        attendance_status: "PRESENT",
        is_current_performer: true,
        on_stage: true,
        is_scored: Boolean(stageCard?.my_scoring_status?.is_scored),
        has_scored: Boolean(stageCard?.my_scoring_status?.is_scored),
        total_score: stageCard?.my_scoring_status?.total_score,
        my_score: stageCard?.my_scoring_status?.total_score,
        my_scores: stageCard?.my_scoring_status?.scores,
        my_comments: stageCard?.my_scoring_status?.comments,
      };
      if (activeContestant?._id === liveC._id) {
        setActiveContestant(null);
      } else {
        setContestants((prev) => [liveC, ...prev]);
        setActiveContestant(liveC);
      }
    }
  };

  // Load rounds when competition changes
  useEffect(() => {
    if (!selectedComp?._id) return;
    judgeCompetitionsApi.rounds(selectedComp._id)
      .then((rd) => {
        setRoundsData(rd);
        const targetR = rd?.current_round || 1;
        setSelectedRound(targetR);
        selectedRoundRef.current = targetR;
      })
      .catch(() => setRoundsData(null));
  }, [selectedComp?._id]);

  // Reload contestants when competition or selected round changes
  useEffect(() => {
    if (!selectedComp?._id) return;
    selectedRoundRef.current = selectedRound;
    setActiveContestant(null);
    loadContestantsForComp(selectedComp._id, selectedRound);
  }, [selectedComp?._id, selectedRound, loadContestantsForComp]);

  // Load draft scores when active contestant opens
  useEffect(() => {
    if (!activeContestant?._id || !selectedComp?._id) return;
    setScoreNotice(null);

    // Initialize scores based on criteria
    const defaultScores: Record<string, number> = {};
    const criteria = selectedComp.judging_criteria?.length
      ? selectedComp.judging_criteria
      : [
        { name: "Technical Execution", max_score: 25 },
        { name: "Creativity & Originality", max_score: 25 },
        { name: "Presentation & Style", max_score: 25 },
        { name: "Overall Impact", max_score: 25 },
      ];

    criteria.forEach((c) => {
      defaultScores[c.name] = Math.round(c.max_score * 0.7);
    });

    const isAlreadyScored = Boolean(
      activeContestant.is_scored ||
      activeContestant.has_scored ||
      activeContestant.status === "Scored" ||
      activeContestant.is_locked
    );

    if (isAlreadyScored) {
      if (activeContestant.my_scores && Object.keys(activeContestant.my_scores).length > 0) {
        setScores(activeContestant.my_scores);
      } else {
        setScores(defaultScores);
      }
      setComments(activeContestant.my_comments || "");
      return;
    }

    judgeCompetitionsApi
      .getDraft(selectedComp._id, activeContestant._id)
      .then((draft) => {
        if (draft && draft.scores && Object.keys(draft.scores).length > 0) {
          setScores(draft.scores);
          setComments(draft.comments || "");
        } else {
          setScores(defaultScores);
          setComments("");
        }
      })
      .catch(() => {
        setScores(defaultScores);
        setComments("");
      });
  }, [activeContestant?._id, selectedComp?._id]);

  // Criteria fallback
  const criteriaList: JudgingCriterion[] = useMemo(() => {
    if (selectedComp?.judging_criteria && selectedComp.judging_criteria.length > 0) {
      return selectedComp.judging_criteria;
    }
    return [
      { name: "Technical Execution", max_score: 25, weight: 1.0 },
      { name: "Creativity & Originality", max_score: 25, weight: 1.0 },
      { name: "Presentation & Style", max_score: 25, weight: 1.0 },
      { name: "Overall Impact", max_score: 25, weight: 1.0 },
    ];
  }, [selectedComp]);

  // Calculated weighted total
  const calculatedTotal = useMemo(() => {
    let total = 0;
    criteriaList.forEach((c) => {
      const s = scores[c.name] || 0;
      total += s * (c.weight || 1.0);
    });
    return Math.round(total * 10) / 10;
  }, [scores, criteriaList]);

  const maxPossibleTotal = useMemo(() => {
    return criteriaList.reduce((acc, c) => acc + c.max_score * (c.weight || 1.0), 0);
  }, [criteriaList]);

  // Handle Draft Save
  const handleSaveDraft = async () => {
    if (!selectedComp || !activeContestant) return;
    setSavingDraft(true);
    setScoreNotice(null);
    try {
      await judgeCompetitionsApi.saveDraft(selectedComp._id, activeContestant._id, scores, comments, selectedRound);
      setScoreNotice({ tone: "success", text: "Draft auto-saved successfully." });
    } catch (err: any) {
      setScoreNotice({ tone: "error", text: err?.message || "Failed to save draft." });
    } finally {
      setSavingDraft(false);
    }
  };

  // Handle Official Score Submit
  const handleSubmitScore = async () => {
    if (!activeContestant) return;
    const isAlreadyScored = Boolean(
      activeContestant.is_scored ||
      activeContestant.has_scored ||
      activeContestant.status === "Scored" ||
      activeContestant.is_locked
    );
    if (isAlreadyScored) {
      setScoreNotice({ tone: "error", text: "You have already submitted an official score for this participant in this competition round. Each participant can only be scored once per round." });
      return;
    }

    setSubmittingScore(true);
    setScoreNotice(null);
    try {
      const res = await judgeCompetitionsApi.submitScore(activeContestant._id, scores, comments, selectedRound);
      setScoreNotice({ tone: "success", text: "Official score successfully submitted!" });
      const finalScore = res.total_score ?? calculatedTotal;
      setContestants((prev) =>
        prev.map((c) =>
          c._id === activeContestant._id
            ? {
              ...c,
              is_scored: true,
              has_scored: true,
              is_locked: true,
              status: "Scored",
              my_score: finalScore,
              total_score: finalScore,
              my_scores: scores,
              my_comments: comments,
            }
            : c
        )
      );
      setActiveContestant((prev) =>
        prev
          ? {
            ...prev,
            is_scored: true,
            has_scored: true,
            is_locked: true,
            status: "Scored",
            my_score: finalScore,
            total_score: finalScore,
            my_scores: scores,
            my_comments: comments,
          }
          : null
      );
      if (selectedComp) {
        loadStagePerformer(selectedComp._id);
        setTimeout(() => {
          loadContestantsForComp(selectedComp._id, selectedRoundRef.current);
          loadStagePerformer(selectedComp._id);
        }, 1200);
      }
    } catch (err: any) {
      setScoreNotice({ tone: "error", text: err?.message || "Failed to submit score. Verify session PIN or score range." });
    } finally {
      setSubmittingScore(false);
    }
  };

  // Handle Verify Session PIN
  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedComp || !sessionPin.trim()) return;
    setPinVerifying(true);
    setPinError(null);
    try {
      await judgeCompetitionsApi.verifyPin(selectedComp._id, sessionPin.trim());
      setPinVerified(true);
      setShowPinModal(false);
      setSessionPin("");
      // Reload contestants
      loadContestantsForComp(selectedComp._id, selectedRoundRef.current);
    } catch (err: any) {
      setPinError(err?.message || "Invalid Session PIN. Please ask event coordinators.");
    } finally {
      setPinVerifying(false);
    }
  };

  // Handle COI Skip
  const handleSkipContestant = async () => {
    if (!selectedComp || !activeContestant || !coiReason.trim()) return;
    setSkipping(true);
    try {
      await judgeCompetitionsApi.skipContestant(selectedComp._id, activeContestant._id, coiReason.trim());
      setShowCoiModal(false);
      setCoiReason("");
      setActiveContestant(null);
      loadContestantsForComp(selectedComp._id);
    } catch (err: any) {
      setScoreNotice({ tone: "error", text: err?.message || "Could not skip contestant." });
    } finally {
      setSkipping(false);
    }
  };

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    for (const c of contestants) {
      if (c.category && typeof c.category === "string" && c.category.trim()) {
        set.add(c.category.trim());
      }
    }
    const compCats = (selectedComp as any)?.categories;
    if (Array.isArray(compCats)) {
      for (const cat of compCats) {
        const name = typeof cat === "string" ? cat : cat?.name;
        if (name && typeof name === "string" && name.trim()) set.add(name.trim());
      }
    }
    return Array.from(set);
  }, [contestants, selectedComp]);

  const presentCount = useMemo(() => {
    return contestants.filter((c) => Boolean(c.is_present || c.attendance_status === "PRESENT")).length;
  }, [contestants]);

  // Filtered & Sorted Contestants: Ordered by Venue Check-in Time (attended_at) & Category
  const filteredContestants = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = contestants.filter((c) => {
      const matchSearch =
        q === "" ||
        (c.user_name || "").toLowerCase().includes(q) ||
        (c.user_email || "").toLowerCase().includes(q) ||
        (c.title || "").toLowerCase().includes(q) ||
        (c.registration_reference || "").toLowerCase().includes(q) ||
        (c.registration_number || "").toLowerCase().includes(q) ||
        (c.reg_no || "").toLowerCase().includes(q);

      if (!matchSearch) return false;

      if (selectedCategory !== "ALL") {
        if ((c.category || "").trim().toLowerCase() !== selectedCategory.trim().toLowerCase()) {
          return false;
        }
      }

      const isScored = Boolean(
        c.is_scored || c.has_scored || c.status === "Scored" || c.is_locked
      );

      if (filter === "pending") return !isScored;
      if (filter === "scored") return isScored;
      if (filter === "present") return Boolean(c.is_present || c.attendance_status === "PRESENT");
      return true;
    });

    const liveEmail = (stageCard?.current_performer?.user_email || "").toLowerCase().trim();
    const liveSubId = String(stageCard?.current_performer?.submission_id || "").trim();

    // Sort strictly according to venue entry order:
    // 1. Current on-stage performer is #1
    // 2. Present contestants sorted by check-in timestamp (attended_at ascending)
    // 3. Fallback to stage_order
    list.sort((a, b) => {
      const aIsLive = Boolean(
        a.is_current_performer ||
        (a as any).on_stage ||
        (liveSubId && a._id === liveSubId) ||
        (liveEmail && (a.user_email || "").toLowerCase().trim() === liveEmail)
      );
      const bIsLive = Boolean(
        b.is_current_performer ||
        (b as any).on_stage ||
        (liveSubId && b._id === liveSubId) ||
        (liveEmail && (b.user_email || "").toLowerCase().trim() === liveEmail)
      );

      if (aIsLive && !bIsLive) return -1;
      if (!aIsLive && bIsLive) return 1;

      const aPresent = Boolean(a.is_present || a.attendance_status === "PRESENT");
      const bPresent = Boolean(b.is_present || b.attendance_status === "PRESENT");
      if (aPresent && !bPresent) return -1;
      if (!aPresent && bPresent) return 1;

      if (aPresent && bPresent) {
        const aTime = a.attended_at ? new Date(a.attended_at).getTime() : 0;
        const bTime = b.attended_at ? new Date(b.attended_at).getTime() : 0;
        if (aTime && bTime && aTime !== bTime) {
          return aTime - bTime;
        }
      }

      return (a.stage_order ?? 9999) - (b.stage_order ?? 9999);
    });

    return list;
  }, [contestants, search, filter, selectedCategory, stageCard]);

  const totalCount = contestants.length;
  const scoredCount = useMemo(() => {
    return contestants.filter((c) => Boolean(c.is_scored || c.has_scored || c.status === "Scored" || c.is_locked)).length;
  }, [contestants]);
  const pendingCount = totalCount - scoredCount;

  // Active Contestant Stage Queue Positioning (1 of 20, 2 of 20...)
  const currentIndex = activeContestant
    ? filteredContestants.findIndex((c) => c._id === activeContestant._id)
    : -1;

  const handleLogout = () => {
    tokenStore.clear();
    logout();
    router.replace("/judge/login");
  };

  const isAlreadyScored = Boolean(
    activeContestant?.is_scored ||
    activeContestant?.has_scored ||
    activeContestant?.status === "Scored" ||
    activeContestant?.is_locked
  );

  // Live scoring panel — single instance, placed either in the desktop side column
  // or inline under the selected contestant card on mobile/tablet.
  const scoringPanel = activeContestant ? (
    <motion.div
      key={activeContestant._id}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.35, ease: EASE }}
      className="flex flex-col gap-5 sm:gap-6 rounded-2xl sm:rounded-3xl border border-[var(--accent)]/40 lg:border-[var(--border)] bg-[var(--bg-elevated)] p-4 sm:p-6 shadow-2xl ring-1 ring-[var(--accent)]/20 lg:ring-0 sm:col-span-2 lg:col-span-7"
    >
      {/* Panel Header with User Profile Spotlight */}
      <div className="flex flex-col gap-3 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-3.5">
          <div className="relative size-12 shrink-0 overflow-hidden rounded-full border-2 border-[var(--accent)] bg-[var(--surface-2)] shadow-md">
            <img
              src={imageFor(activeContestant.profile_photo, 1)}
              alt=""
              className="size-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">
                Contestant Under Evaluation
              </span>
              {(activeContestant.registration_reference || activeContestant.registration_number || activeContestant.reg_no) && (
                <span className="rounded bg-cyan-500/10 border border-cyan-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-400">
                  {activeContestant.registration_reference || activeContestant.registration_number || activeContestant.reg_no}
                </span>
              )}
            </div>
            <h2 className="mt-0.5 text-base font-bold text-[var(--fg)] sm:text-lg truncate">
              {activeContestant.user_name || activeContestant.user_email}
            </h2>
            <p className="text-xs text-[var(--fg-subtle)] truncate">
              {activeContestant.user_email}
              {activeContestant.user_phone ? ` • ${activeContestant.user_phone}` : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 sm:justify-end">
          {/* Contestant Index Badge (Stage Authority: Super Admin controls live sequence) */}
          <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5">
            <span className="text-[11px] font-mono font-bold text-[var(--fg-subtle)] whitespace-nowrap">
              Contestant #{currentIndex >= 0 ? currentIndex + 1 : 1} of {filteredContestants.length}
            </span>
          </div>

          {activeContestant.submission_url && (
            <a
              href={activeContestant.submission_url}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-xs font-semibold text-[var(--fg-muted)] hover:text-[var(--fg)]"
            >
              <ExternalLink className="size-3" /> View Entry
            </a>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setActiveContestant(null)}
            className="size-8 p-0"
          >
            ✕
          </Button>
        </div>
      </div>

      {/* Performance Submission Media Viewer */}
      {activeContestant.submission_url && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg)]/80 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--fg-subtle)] flex items-center gap-1.5">
              <Award className="size-3.5 text-[var(--accent)]" /> Submitted Performance
            </span>
            <a
              href={activeContestant.submission_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              Open raw link <ExternalLink className="size-3" />
            </a>
          </div>

          {/* YouTube Player */}
          {getYouTubeEmbedUrl(activeContestant.submission_url) ? (
            <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[var(--border)] bg-black shadow-md">
              <iframe
                src={getYouTubeEmbedUrl(activeContestant.submission_url)!}
                title="Contestant Performance Video"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="size-full border-0"
              />
            </div>
          ) : isAudio(activeContestant.submission_url) ? (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3">
              <audio controls className="w-full" src={activeContestant.submission_url}>
                Your browser does not support audio playback.
              </audio>
            </div>
          ) : null}

          {/* Other Parsed Files */}
          {activeContestant.parsed_files && activeContestant.parsed_files.length > 1 && (
            <div className="flex flex-col gap-2 pt-2 border-t border-[var(--border)]/60">
              <span className="text-[11px] font-semibold text-[var(--fg-subtle)]">Attached Submissions:</span>
              <div className="flex flex-wrap gap-2">
                {activeContestant.parsed_files.map((f, i) => (
                  <a
                    key={i}
                    href={f.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)] hover:border-[var(--border-strong)] transition-colors"
                  >
                    <FileText className="size-3 text-[var(--accent)]" /> {f.label}
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Awaiting Media Upload Notice */}
      {!activeContestant.submission_url && (!activeContestant.parsed_files || activeContestant.parsed_files.length === 0) && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs text-amber-300 shadow-sm">
          <AlertCircle className="size-5 shrink-0 text-amber-400 mt-0.5" />
          <div>
            <p className="font-bold text-sm text-amber-200">Awaiting Performance Media</p>
            <p className="mt-1 text-amber-300/80 leading-relaxed">
              This contestant is officially registered in this competition, but has not yet uploaded their performance audition (YouTube link or audio track).
            </p>
          </div>
        </div>
      )}

      {/* Locked / Already Scored Official Banner */}
      {isAlreadyScored && (
        <div className="flex items-center gap-3.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-emerald-300 shadow-md">
          <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-500/20 text-emerald-400">
            <CheckCircle2 className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-sm text-emerald-200">Official Score Submitted &amp; Finalized</span>
              <span className="rounded-full bg-emerald-500/25 px-2.5 py-0.5 text-[10.5px] font-black text-emerald-300">
                Total: {activeContestant.my_score ?? activeContestant.total_score ?? calculatedTotal} pts
              </span>
            </div>
            <p className="mt-0.5 text-xs text-emerald-300/80">
              You have already submitted your official score for this participant. Re-scoring is disabled to ensure fairness.
            </p>
          </div>
        </div>
      )}

      {/* Notice & Next Contestant Fast-Action */}
      {scoreNotice && (
        <div
          className={cn(
            "flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border p-4 text-xs font-semibold shadow-sm",
            scoreNotice.tone === "success"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-400"
              : "border-[var(--error)]/30 bg-[color-mix(in_srgb,var(--error)_10%,transparent)] text-[var(--error)]"
          )}
        >
          <div className="flex items-center gap-2">
            {scoreNotice.tone === "success" ? (
              <CheckCircle2 className="size-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="size-4 text-[var(--error)] shrink-0" />
            )}
            <span>{scoreNotice.text}</span>
          </div>
        </div>
      )}

      {/* Live Total Score Overview Card */}
      <div className="rounded-2xl border border-[var(--border)] bg-gradient-to-r from-[var(--bg)] via-[var(--surface-2)] to-[var(--bg)] p-4 sm:p-5 shadow-inner">
        <div className="flex items-center justify-between gap-3">
          <div>
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[var(--fg-subtle)] block">
              Evaluation Total {isAlreadyScored && "(Finalized)"}
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className={cn(
                "text-2xl sm:text-3xl font-black font-mono leading-none",
                isAlreadyScored ? "text-emerald-400" : "text-[var(--accent)]"
              )}>
                {isAlreadyScored ? (activeContestant.my_score ?? activeContestant.total_score ?? calculatedTotal) : calculatedTotal}
              </span>
              <span className="text-xs font-mono text-[var(--fg-subtle)]">
                / {maxPossibleTotal} pts
              </span>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-mono font-bold text-white/90">
                {Math.round((calculatedTotal / (maxPossibleTotal || 1)) * 100)}%
              </span>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[11px] font-mono text-[var(--fg-muted)] block">
              {Object.keys(scores).filter((k) => (scores[k] ?? 0) > 0).length} of {criteriaList.length} evaluated
            </span>
            {Object.keys(scores).filter((k) => (scores[k] ?? 0) > 0).length === criteriaList.length ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 mt-1">
                <Check className="size-3" /> Ready to Submit
              </span>
            ) : (
              <span className="text-[11px] font-medium text-amber-400 mt-1 block">
                Pending criteria
              </span>
            )}
          </div>
        </div>

        {/* Animated Progress Bar */}
        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-black/40 border border-white/5">
          <div
            className={cn(
              "h-full transition-all duration-300 rounded-full",
              isAlreadyScored
                ? "bg-emerald-500"
                : calculatedTotal / maxPossibleTotal >= 0.8
                  ? "bg-gradient-to-r from-[var(--accent)] to-emerald-400"
                  : calculatedTotal / maxPossibleTotal >= 0.5
                    ? "bg-gradient-to-r from-amber-500 to-[var(--accent)]"
                    : "bg-amber-500"
            )}
            style={{ width: `${Math.min(100, Math.max(5, (calculatedTotal / (maxPossibleTotal || 1)) * 100))}%` }}
          />
        </div>
      </div>

      {/* Criteria Scoring Inputs */}
      <div className="flex flex-col gap-4 sm:gap-5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--fg-subtle)]">
            Evaluation Criteria {isAlreadyScored && "(Read-Only)"}
          </span>
          <span className="text-[11px] font-mono text-[var(--fg-subtle)]">
            Tap numbers or use +/-
          </span>
        </div>

        {criteriaList.map((crit) => {
          const currentVal = scores[crit.name] ?? 0;
          const maxScore = crit.max_score || 10;
          const isTenScale = maxScore <= 10;
          const quickNumbers = isTenScale
            ? Array.from({ length: maxScore }, (_, i) => i + 1)
            : [5, 10, 15, 20, 25].filter((n) => n <= maxScore);

          const handleStep = (delta: number) => {
            if (isAlreadyScored) return;
            const next = Math.max(0, Math.min(maxScore, currentVal + delta));
            setScores((prev) => ({ ...prev, [crit.name]: next }));
          };

          const handleSetScore = (val: number) => {
            if (isAlreadyScored) return;
            setScores((prev) => ({ ...prev, [crit.name]: val }));
          };

          return (
            <div
              key={crit.name}
              className={cn(
                "flex flex-col gap-3 rounded-2xl border p-4 sm:p-5 transition-all",
                isAlreadyScored
                  ? "border-emerald-500/20 bg-[var(--bg)]/40"
                  : "border-[var(--border)] bg-[var(--bg)]/80 hover:border-[var(--accent)]/40 shadow-sm"
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-sm font-bold text-[var(--fg)] flex items-center gap-2">
                    <span>{crit.name}</span>
                    {currentVal > 0 && (
                      <span className="size-1.5 rounded-full bg-emerald-400" />
                    )}
                  </h4>
                  {crit.description && (
                    <p className="mt-0.5 text-[11px] text-[var(--fg-subtle)] leading-relaxed">{crit.description}</p>
                  )}
                </div>

                {/* Stepper with [-] and [+] touch buttons */}
                <div className="flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-1 shrink-0">
                  <button
                    type="button"
                    disabled={isAlreadyScored || currentVal <= 0}
                    onClick={() => handleStep(-1)}
                    className="grid size-8 sm:size-9 place-items-center rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)] hover:text-white hover:bg-white/10 active:scale-95 disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer"
                    title="Decrease 1 point"
                  >
                    <Minus className="size-3.5 sm:size-4" />
                  </button>

                  <div className="min-w-12 text-center px-1">
                    <span className={cn(
                      "font-mono text-base sm:text-lg font-black block leading-none",
                      isAlreadyScored ? "text-emerald-400" : currentVal > 0 ? "text-[var(--accent)]" : "text-white/40"
                    )}>
                      {currentVal}
                    </span>
                    <span className="text-[9.5px] font-mono text-[var(--fg-subtle)] block uppercase">
                      / {maxScore}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={isAlreadyScored || currentVal >= maxScore}
                    onClick={() => handleStep(1)}
                    className="grid size-8 sm:size-9 place-items-center rounded-lg border border-[var(--border)] bg-[var(--bg)] text-[var(--fg-muted)] hover:text-white hover:bg-white/10 active:scale-95 disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer"
                    title="Increase 1 point"
                  >
                    <Plus className="size-3.5 sm:size-4" />
                  </button>
                </div>
              </div>

              {/* Quick Tap Score Numbers (Pill buttons for 1-tap mobile scoring) */}
              {!isAlreadyScored && (
                <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto pb-1 pt-1 scrollbar-none">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--fg-subtle)] mr-1 shrink-0">
                    Quick:
                  </span>
                  {quickNumbers.map((num) => {
                    const isSelected = currentVal === num;
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() => handleSetScore(num)}
                        className={cn(
                          "grid size-8 sm:size-9 place-items-center rounded-xl text-xs sm:text-sm font-mono font-bold transition-all cursor-pointer shrink-0",
                          isSelected
                            ? "bg-gradient-to-r from-[var(--accent)] to-rose-600 text-white shadow-md shadow-[var(--accent)]/30 scale-105 font-black ring-2 ring-white/20"
                            : "border border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg-muted)] hover:text-white hover:border-[var(--border-strong)] active:scale-95"
                        )}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Touch Range Slider */}
              <div className="pt-1">
                <input
                  type="range"
                  min={0}
                  max={maxScore}
                  step={1}
                  value={currentVal}
                  disabled={isAlreadyScored}
                  onChange={(e) => handleSetScore(parseFloat(e.target.value) || 0)}
                  className={cn(
                    "h-2.5 w-full appearance-none rounded-lg touch-pan-y",
                    isAlreadyScored
                      ? "cursor-not-allowed bg-[var(--border)] opacity-60 accent-emerald-500"
                      : "cursor-pointer bg-[var(--border-strong)] accent-[var(--accent)]"
                  )}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Feedback / Comments with Quick Tag Presets */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold uppercase tracking-wider text-[var(--fg-subtle)]">
            Judges Feedback &amp; Comments {isAlreadyScored && "(Submitted)"}
          </label>
          <span className="text-[10px] text-[var(--fg-subtle)] font-mono">Optional</span>
        </div>

        {!isAlreadyScored && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            <span className="text-[10px] font-mono font-bold text-[var(--fg-subtle)] shrink-0">Tags:</span>
            {[
              "🌟 Outstanding performance",
              "🔥 Incredible energy & stage presence",
              "🎵 Great rhythm & tempo",
              "👏 Strong technical execution",
              "✨ Very expressive & engaging",
              "⚡ High confidence",
              "💡 Focus on breath & posture",
              "🎯 Needs tighter transitions",
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setComments((prev) => {
                    const trimmed = prev.trim();
                    if (!trimmed) return preset;
                    if (trimmed.includes(preset)) return trimmed;
                    return `${trimmed}\n${preset}`;
                  });
                }}
                className="rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--fg-muted)] hover:text-white hover:border-[var(--accent)] hover:bg-[var(--accent)]/10 transition-all shrink-0 cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>
        )}

        <textarea
          rows={3}
          value={comments}
          disabled={isAlreadyScored}
          onChange={(e) => !isAlreadyScored && setComments(e.target.value)}
          placeholder={isAlreadyScored ? "No comments submitted." : "Constructive feedback for the participant (or tap tags above)…"}
          className={cn(
            "w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-xs sm:text-sm text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--accent)] focus:outline-none transition-all",
            isAlreadyScored && "cursor-not-allowed opacity-75 bg-[var(--surface-2)]/60"
          )}
        />
      </div>

      {/* Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
        {isAlreadyScored ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
            <span className="inline-flex items-center gap-2 text-xs font-bold text-emerald-400">
              <CheckCircle2 className="size-4" /> Score Recorded ({activeContestant.my_score ?? activeContestant.total_score ?? calculatedTotal} pts)
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setActiveContestant(null)}
              >
                Close Worksheet
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 w-full">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowCoiModal(true)}
              className="gap-1.5 text-[var(--fg-subtle)] hover:text-[var(--error)] text-xs self-start sm:self-center"
            >
              <SkipForward className="size-4" /> Declare COI / Skip
            </Button>

            <div className="flex items-center gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="md"
                loading={savingDraft}
                onClick={handleSaveDraft}
                className="gap-1.5 text-xs sm:text-sm flex-1 sm:flex-initial"
              >
                <Save className="size-4" /> <span>Save Draft</span>
              </Button>

              <Button
                type="button"
                variant="primary"
                size="md"
                loading={submittingScore}
                onClick={handleSubmitScore}
                className="gap-1.5 text-xs sm:text-sm font-bold flex-1 sm:flex-initial bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-lg shadow-emerald-600/30 min-h-[44px]"
              >
                <Send className="size-4" /> <span>Submit Score</span>
              </Button>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  ) : null;

  return (
    <div className="relative min-h-dvh bg-[var(--bg)] text-[var(--fg)]">
      <Spotlights />

      {/* ── Top Navigation Bar ── */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9.5 place-items-center rounded-xl shadow-inner" style={{ background: "var(--grad-brand)" }}>
                <Gavel className="size-4.5 text-white" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-sm font-bold tracking-tight text-[var(--fg)] sm:text-base">Judges Scoring Portal</h1>
                  <Badge tone="brand">Official</Badge>
                </div>
                <p className="text-[11px] font-mono text-[var(--fg-subtle)] truncate max-w-[150px] sm:max-w-xs">
                  {user?.email || "Authenticated Judge Session"}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/leaderboard"
              target="_blank"
              className="hidden md:inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--fg-muted)] hover:border-[var(--accent)] hover:text-[var(--fg)] transition-all"
              title="Open public leaderboard standings in new tab"
            >
              <Trophy className="size-3.5 text-[var(--accent)]" />
              <span>Live Standings</span>
              <ExternalLink className="size-3 text-[var(--fg-subtle)]" />
            </Link>
            {selectedComp && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowPinModal(true)}
                className="hidden gap-1.5 sm:inline-flex"
              >
                {pinVerified ? <Unlock className="size-3.5 text-[var(--success)]" /> : <Lock className="size-3.5 text-[var(--accent)]" />}
                <span>Session PIN</span>
              </Button>
            )}

            <Button variant="ghost" size="sm" onClick={handleLogout} className="gap-1.5 text-[var(--fg-subtle)] hover:text-[var(--error)]">
              <LogOut className="size-4" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </div>
      </header>

      {/* ── Main Container ── */}
      <main className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 py-4 sm:py-8">
        {loading ? (
          <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4">
            <span className="size-8 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" />
            <p className="text-sm text-[var(--fg-muted)]">Loading your assigned competitions…</p>
          </div>
        ) : error ? (
          <div className="mx-auto max-w-lg rounded-2xl border border-[var(--error)]/30 bg-[color-mix(in_srgb,var(--error)_8%,transparent)] p-8 text-center shadow-lg">
            <AlertCircle className="mx-auto size-12 text-[var(--error)]" />
            <h2 className="mt-4 text-xl font-bold text-[var(--fg)]">
              {isAuthError ? "Authentication Required" : "Connection Issue / Server Busy"}
            </h2>
            <p className="mt-2 text-sm text-[var(--fg-muted)]">{error}</p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Button onClick={() => loadCompetitions(1)} className="gap-2" size="md">
                <RefreshCw className="size-4" /> Try Again / Reload
              </Button>
              {isAuthError && (
                <Button onClick={() => router.push("/judge/login")} variant="outline" size="md">
                  Sign In to Judge Portal
                </Button>
              )}
            </div>
          </div>
        ) : competitions.length === 0 ? (
          <div className="mx-auto max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-12 text-center">
            <Trophy className="mx-auto size-12 text-[var(--fg-subtle)]" />
            <h2 className="mt-4 text-lg font-bold text-[var(--fg)]">No Competitions Assigned Yet</h2>
            <p className="mt-2 text-sm text-[var(--fg-muted)]">
              Your registered judge email {user?.email ? <strong>({user.email})</strong> : null} has not been assigned to any active competitions yet. Please contact Event Administration to link your assignments.
            </p>
            <Button onClick={() => loadCompetitions(1)} variant="outline" size="sm" className="mt-6 gap-2">
              <RefreshCw className="size-4" /> Refresh Assignments
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-8">
            {/* ── Competitions Selector Bar ── */}
            <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--accent)]">Active Assignment</span>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  {competitions.map((c) => {
                    const active = selectedComp?._id === c._id;
                    return (
                      <button
                        key={c._id}
                        onClick={() => {
                          setSelectedComp(c);
                          setSelectedCategory("ALL");
                          setScoreboardSearch("");
                        }}
                        className={cn(
                          "flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold transition-all duration-200",
                          active
                            ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-[var(--fg)] shadow-sm"
                            : "border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                        )}
                      >
                        <Award className={cn("size-4", active ? "text-[var(--accent)]" : "text-[var(--fg-subtle)]")} />
                        <span>{c.title}</span>
                        {c.category && (
                          <span className="text-[11px] font-normal text-[var(--fg-subtle)]">({c.category})</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Competition Status Pill */}
              {selectedComp && (() => {
                const compLifecycle = getCompetitionLifecycle(selectedComp);
                return (
                  <div className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)]/60 px-4 py-2.5 backdrop-blur-md">
                    <div className="text-right">
                      <p className="text-[10.5px] uppercase tracking-wider text-[var(--fg-subtle)]">
                        {compLifecycle.isLive
                          ? "Competition Live"
                          : selectedComp.start_date
                            ? `Starts ${formatEventDate(selectedComp.start_date)}`
                            : "Scoring Phase"}
                      </p>
                      <div className="flex items-center justify-end gap-1.5 text-xs font-bold text-[var(--fg)]">
                        {compLifecycle.isLive && (
                          <span className="inline-flex items-center gap-1 text-rose-400 font-extrabold uppercase text-[10.5px] tracking-wider">
                            <Radio className="size-3 animate-pulse" /> Live Now
                          </span>
                        )}
                        <span>
                          {selectedComp.judging_status === "CLOSED" ? "Closed" : "Open for Scoring"}
                        </span>
                      </div>
                    </div>
                    <span
                      className={cn(
                        "size-2.5 rounded-full",
                        selectedComp.judging_status === "CLOSED"
                          ? "bg-[var(--error)]"
                          : compLifecycle.isLive
                            ? "animate-ping bg-rose-500"
                            : "animate-pulse bg-[var(--success)]"
                      )}
                    />
                  </div>
                );
              })()}
            </section>

            {/* ── Knockout Stages & Round Selector ── */}
            {roundsData && Array.isArray(roundsData.rounds) && roundsData.rounds.length > 1 && (
              <div className="flex flex-col gap-2 rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-[var(--bg-elevated)] to-amber-500/10 p-3.5 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--fg)]">
                    <Layers className="size-4 text-amber-400" />
                    <span>Tournament Stages &amp; Knockout Evaluation:</span>
                  </div>
                  <span className="text-[11px] font-medium text-[var(--fg-muted)]">
                    Active: Stage {roundsData.current_round ?? 1} of {roundsData.total_rounds ?? roundsData.rounds.length}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {roundsData.rounds.map((rd: any) => {
                    const isSelected = selectedRound === rd.round_number;
                    const isActiveStage = rd.round_number === (roundsData.current_round ?? 1);
                    const isCompleted = rd.status === "COMPLETED";

                    return (
                      <button
                        key={rd.round_number}
                        type="button"
                        onClick={() => {
                          setSelectedRound(rd.round_number);
                          selectedRoundRef.current = rd.round_number;
                          if (selectedComp?._id) {
                            setActiveContestant(null);
                            loadContestantsForComp(selectedComp._id, rd.round_number);
                          }
                        }}
                        className={cn(
                          "flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all shadow-xs cursor-pointer",
                          isSelected
                            ? "border-amber-400 bg-amber-500/20 text-amber-200 ring-2 ring-amber-400/40 font-black shadow-md"
                            : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-white"
                        )}
                      >
                        <span>{rd.name || `Round ${rd.round_number}`}</span>
                        {isActiveStage ? (
                          <span className="rounded-full bg-emerald-500/25 border border-emerald-500/40 px-2 py-0.5 text-[9.5px] font-extrabold text-emerald-300 animate-pulse">
                            Active Stage
                          </span>
                        ) : isCompleted ? (
                          <span className="rounded-full bg-slate-500/20 border border-slate-500/30 px-2 py-0.5 text-[9.5px] font-bold text-slate-300">
                            Completed
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 text-[9.5px] font-bold text-amber-300">
                            Upcoming
                          </span>
                        )}
                        {rd.advancing_count && !rd.is_final_round && (
                          <span className="text-[10px] text-amber-300 font-mono">
                            (Top {rd.advancing_count} advance)
                          </span>
                        )}
                        {rd.is_final_round && (
                          <span className="text-[10px] text-yellow-300 font-mono">
                            👑 Grand Finale
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ── Main View Selector Tabs (Evaluation vs Live Scoreboard & Standings) ── */}
            <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--border)] pb-4">
              <div className="flex w-full items-center gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-1.5 shadow-sm sm:w-auto sm:gap-2">
                <button
                  onClick={() => setActiveTab("evaluate")}
                  className={cn(
                    "flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition-all duration-200 sm:flex-initial sm:gap-2 sm:px-4 sm:text-sm",
                    activeTab === "evaluate"
                      ? "bg-[var(--accent)] text-white shadow-md"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                  )}
                >
                  <Gavel className="size-4 shrink-0" />
                  <span className="sm:hidden">Evaluate</span>
                  <span className="hidden sm:inline">Contestant Evaluation</span>
                  <span className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-bold",
                    activeTab === "evaluate" ? "bg-white/20 text-white" : "bg-[var(--bg)] text-[var(--fg-subtle)]"
                  )}>
                    {contestants.length}
                  </span>
                </button>

                <button
                  onClick={() => {
                    setActiveTab("scoreboard");
                    if (selectedComp) loadContestantsForComp(selectedComp._id, selectedRoundRef.current);
                  }}
                  className={cn(
                    "flex flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition-all duration-200 sm:flex-initial sm:gap-2 sm:px-4 sm:text-sm",
                    activeTab === "scoreboard"
                      ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                  )}
                >
                  <Trophy className={cn("size-4 shrink-0", activeTab === "scoreboard" ? "text-amber-200" : "text-amber-400")} />
                  <span className="sm:hidden">Scoreboard</span>
                  <span className="hidden sm:inline">Live Scoreboard &amp; Standings</span>
                  <span className={cn(
                    "hidden rounded-full px-2 py-0.5 text-[10px] font-bold sm:inline",
                    activeTab === "scoreboard" ? "bg-black/20 text-amber-100" : "bg-amber-400/10 text-amber-400"
                  )}>
                    1st • 2nd • 3rd
                  </span>
                </button>
              </div>

              {activeTab === "scoreboard" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => selectedComp && loadContestantsForComp(selectedComp._id, selectedRoundRef.current)}
                  className="gap-2 self-start sm:self-auto"
                  disabled={contestantsLoading}
                >
                  <RefreshCw className={cn("size-3.5", contestantsLoading && "animate-spin")} />
                  <span>Refresh Standings</span>
                </Button>
              )}
            </section>

            {/* ── Real-time Active On-Stage Performer Hero Card & Inline Scoring ── */}
            {stageCard?.has_active_performer && stageCard?.current_performer && (
              <div ref={stageHeroRef} className="mb-6 flex flex-col gap-4">
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn(
                    "relative overflow-hidden rounded-3xl border-2 transition-all p-4 sm:p-5 shadow-2xl backdrop-blur-md",
                    isStagePerformerActive
                      ? "border-rose-500 bg-gradient-to-r from-rose-950/60 via-[var(--bg-elevated)] to-rose-950/40 shadow-rose-500/20"
                      : "border-rose-500/50 bg-gradient-to-r from-rose-950/40 via-[var(--bg-elevated)] to-rose-950/20"
                  )}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 sm:gap-4">
                      <div className="relative size-14 sm:size-16 shrink-0 rounded-2xl overflow-hidden border-2 border-rose-500 shadow-md">
                        <img
                          src={imageFor(stageCard.current_performer.user_photo || stageCard.current_performer.avatar, 1)}
                          alt={stageCard.current_performer.user_name}
                          className="size-full object-cover"
                        />
                        {(stageCard.current_performer.is_verified || stageCard.current_performer.verified_badge) && (
                          <span className="absolute bottom-1 right-1">
                            <VerifiedBadge size="sm" />
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500 px-2.5 sm:px-3 py-1 text-[10px] sm:text-[10.5px] font-extrabold uppercase tracking-wider text-white shadow-md animate-pulse">
                            <Radio className="size-3" /> Live on Stage Now
                          </span>
                          <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[10.5px] font-bold text-rose-300 font-mono">
                            Order #{stageCard.current_performer.stage_order || 1}
                          </span>
                          {stageCard.current_performer.category && (
                            <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 text-[10.5px] font-bold text-violet-300 font-mono">
                              {stageCard.current_performer.category}
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1 text-base sm:text-lg font-extrabold text-[var(--fg)] flex items-center gap-1.5 truncate">
                          <span>{stageCard.current_performer.user_name || "Contestant"}</span>
                          {(stageCard.current_performer.is_verified || stageCard.current_performer.verified_badge) && (
                            <VerifiedBadge size="sm" />
                          )}
                        </h3>
                        <p className="text-xs text-[var(--fg-muted)] truncate flex items-center gap-2 mt-0.5">
                          <span>{stageCard.current_performer.entry_title || "Stage Performance"}</span>
                          {stageCard.current_performer.registration_reference && (
                            <>
                              <span>•</span>
                              <span className="font-mono text-cyan-400 font-semibold">{stageCard.current_performer.registration_reference}</span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 self-stretch sm:self-center justify-end">
                      {stageCard?.my_scoring_status?.is_scored || (isStagePerformerActive && isAlreadyScored) ? (
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-emerald-300">
                            <CheckCircle2 className="size-4 text-emerald-400" />
                            <span>Score Submitted ({stageCard?.my_scoring_status?.total_score ?? activeContestant?.my_score ?? calculatedTotal} pts)</span>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleScoreLivePerformer(stageCard.current_performer)}
                            className="text-xs font-bold cursor-pointer"
                          >
                            {isStagePerformerActive ? "Hide Details" : "View Score"}
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="md"
                          variant="accent"
                          onClick={() => handleScoreLivePerformer(stageCard.current_performer)}
                          className={cn(
                            "font-extrabold text-xs shadow-lg gap-2 cursor-pointer w-full sm:w-auto justify-center transition-all",
                            isStagePerformerActive
                              ? "bg-neutral-800 hover:bg-neutral-700 text-white border border-white/20"
                              : "bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-500 hover:to-pink-500 text-white shadow-rose-600/40 hover:scale-102"
                          )}
                        >
                          <Gavel className="size-4" />
                          <span>{isStagePerformerActive ? "Hide Evaluation Panel" : "Evaluate On-Stage Performance"}</span>
                          <ChevronRight className={cn("size-4 transition-transform", isStagePerformerActive && "rotate-90")} />
                        </Button>
                      )}
                    </div>
                  </div>
                </motion.div>

                {/* Live Scoring Panel directly under the On-Stage Performer Hero Card! (Zero scroll required!) */}
                <AnimatePresence mode="wait">
                  {isStagePerformerActive && (
                    <div ref={stagePanelRef} className="scroll-mt-20">
                      {scoringPanel}
                    </div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* ── Scoring Layout: Contestant List + Scoring Drawer ── */}
            {activeTab === "evaluate" && (
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                {/* Contestant List Column */}
                <div className={cn("flex flex-col gap-4", activeContestant && !isStagePerformerActive ? "lg:col-span-5" : "lg:col-span-12")}>
                  {/* Search & Filters */}
                  <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-3 sm:p-4 sm:flex-row sm:items-center sm:justify-between shadow-sm">
                    <div className="relative flex-1">
                      <Search className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--fg-subtle)]" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search contestant by name, CRG ref, email or title…"
                        className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-10 pr-8 text-sm sm:text-xs text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--accent)] focus:outline-none transition-colors"
                      />
                      {search && (
                        <button
                          onClick={() => setSearch("")}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--fg-subtle)] hover:text-[var(--fg)] p-1"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    {/* Filter Pills: All, Present, Pending, Scored */}
                    <div className="flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-1 overflow-x-auto scrollbar-none flex-nowrap">
                      <button
                        onClick={() => setFilter("all")}
                        className={cn(
                          "rounded-lg px-2.5 py-1 text-xs font-semibold transition-all whitespace-nowrap",
                          filter === "all" ? "bg-[var(--accent)] text-white shadow-sm" : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                        )}
                      >
                        All ({totalCount})
                      </button>
                      <button
                        onClick={() => setFilter("present")}
                        className={cn(
                          "rounded-lg px-2.5 py-1 text-xs font-semibold transition-all flex items-center gap-1 whitespace-nowrap",
                          filter === "present" ? "bg-emerald-600 text-white shadow-sm font-bold" : "text-emerald-400 hover:text-emerald-300"
                        )}
                        title="Show only confirmed present participants at the venue"
                      >
                        <span className="size-1.5 rounded-full bg-emerald-400" />
                        Present ({presentCount})
                      </button>
                      <button
                        onClick={() => setFilter("pending")}
                        className={cn(
                          "rounded-lg px-2.5 py-1 text-xs font-semibold transition-all whitespace-nowrap",
                          filter === "pending" ? "bg-[var(--accent)] text-white shadow-sm" : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                        )}
                      >
                        Pending ({pendingCount})
                      </button>
                      <button
                        onClick={() => setFilter("scored")}
                        className={cn(
                          "rounded-lg px-2.5 py-1 text-xs font-semibold transition-all whitespace-nowrap",
                          filter === "scored" ? "bg-[var(--accent)] text-white shadow-sm" : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                        )}
                      >
                        Scored ({scoredCount})
                      </button>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <Button variant="ghost" size="sm" onClick={() => selectedComp && loadContestantsForComp(selectedComp._id, selectedRoundRef.current)}>
                        <RefreshCw className={cn("size-3.5", contestantsLoading && "animate-spin")} />
                      </Button>
                    </div>
                  </div>

                  {/* Category Filter Pills (Junior, Sub-Junior, Senior) */}
                  {availableCategories.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 scrollbar-none flex-nowrap">
                      <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--fg-subtle)] mr-1 shrink-0">Category:</span>
                      <button
                        type="button"
                        onClick={() => setSelectedCategory("ALL")}
                        className={cn(
                          "rounded-full px-3 py-1 text-xs font-bold transition-all whitespace-nowrap shrink-0",
                          selectedCategory === "ALL"
                            ? "bg-[var(--accent)] text-white shadow-sm"
                            : "border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--fg-muted)] hover:text-white"
                        )}
                      >
                        All ({totalCount})
                      </button>
                      {availableCategories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setSelectedCategory(cat)}
                          className={cn(
                            "rounded-full px-3 py-1 text-xs font-bold transition-all whitespace-nowrap shrink-0",
                            selectedCategory === cat
                              ? "bg-violet-600 text-white shadow-sm"
                              : "border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--fg-muted)] hover:text-violet-300"
                          )}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Stage Participation Queue Banner (1 of 20, 2 of 20...) */}
                  {filteredContestants.length > 0 && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-gradient-to-r from-[var(--bg-elevated)] via-[color-mix(in_srgb,var(--accent)_6%,var(--bg-elevated))] to-[var(--bg-elevated)] p-3.5 shadow-sm">
                      <div className="flex items-center gap-2.5">
                        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[var(--accent)]/15 text-[var(--accent)] font-mono font-bold text-xs">
                          {currentIndex >= 0 ? `#${currentIndex + 1}` : "Stage"}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--fg-subtle)]">
                            {activeContestant ? `Contestant ${currentIndex + 1} of ${filteredContestants.length} on Stage` : `Stage Queue (${filteredContestants.length} Contestants)`}
                          </p>
                          <p className="text-xs font-bold text-[var(--fg)] truncate">
                            {activeContestant ? (activeContestant.user_name || activeContestant.user_email) : "Select Contestant #1 to begin evaluating in order"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {!activeContestant ? (
                          <Button
                            size="sm"
                            variant="accent"
                            onClick={() => setActiveContestant(filteredContestants[0])}
                            className="gap-1.5 text-xs font-bold"
                          >
                            <span>Start Queue (#1)</span>
                            <ChevronRight className="size-3.5" />
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setActiveContestant(null)}
                            className="text-xs"
                          >
                            Close Evaluation
                          </Button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Contestants Cards */}
                  {contestantsLoading ? (
                    <div className="flex min-h-[300px] flex-col items-center justify-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)]">
                      <span className="size-6 animate-spin rounded-full border-2 border-[var(--accent)] border-t-transparent" />
                      <p className="text-xs text-[var(--fg-muted)]">Loading submissions…</p>
                    </div>
                  ) : filteredContestants.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--bg-elevated)]/40 p-8 text-center">
                      <p className="text-sm text-[var(--fg-muted)]">No approved contestants match your criteria.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
                      {filteredContestants.map((c, index) => {
                        const isSelected = activeContestant?._id === c._id;
                        const hasVideo = c.submission_url && getYouTubeEmbedUrl(c.submission_url);
                        const hasAudio = c.submission_url && isAudio(c.submission_url);
                        const isScored = Boolean(
                          c.is_scored || c.has_scored || c.status === "Scored" || c.is_locked
                        );
                        return (
                          <Fragment key={c._id}>
                          <motion.div
                            layout
                            onClick={() => {
                              const liveEmail = (stageCard?.current_performer?.user_email || "").toLowerCase().trim();
                              const liveSubId = String(stageCard?.current_performer?.submission_id || "").trim();
                              const isThisOnStage = Boolean(
                                (liveEmail && (c.user_email || "").toLowerCase().trim() === liveEmail) ||
                                (liveSubId && String(c._id) === liveSubId) ||
                                (c as any).is_current_performer ||
                                (c as any).on_stage
                              );

                              if (isThisOnStage && stageCard?.current_performer) {
                                handleScoreLivePerformer(stageCard.current_performer);
                                stageHeroRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                              } else {
                                setActiveContestant((prev) => (prev?._id === c._id ? null : c));
                              }
                            }}
                            className={cn(
                              "group relative cursor-pointer overflow-hidden rounded-2xl border p-4 transition-all duration-200",
                              isScored
                                ? "border-emerald-400/60 bg-[linear-gradient(135deg,#047857_0%,#059669_45%,#065f46_100%)] shadow-[0_0_0_1px_rgba(16,185,129,0.35),0_14px_40px_-12px_rgba(16,185,129,0.65)] ring-1 ring-emerald-300/40 hover:brightness-[1.08] hover:shadow-[0_0_0_1px_rgba(16,185,129,0.5),0_18px_48px_-12px_rgba(16,185,129,0.85)]"
                                : isSelected
                                ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_8%,var(--bg-elevated))] shadow-lg ring-1 ring-[var(--accent)]/50"
                                : "border-[var(--border)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]"
                            )}
                          >
                            {/* Premium "scored/complete" treatment: accent bar + soft corner glow */}
                            {isScored && (
                              <>
                                <span
                                  aria-hidden
                                  className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-white/0 via-white/80 to-white/0"
                                />
                                <span
                                  aria-hidden
                                  className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full bg-white/15 blur-2xl motion-safe:animate-pulse"
                                />
                              </>
                            )}
                            <div className="flex items-start gap-3.5">
                              {/* Contestant Avatar */}
                              <div className="relative size-10 shrink-0 overflow-hidden rounded-full border border-[var(--border)] bg-[var(--surface-2)]">
                                <img
                                  src={imageFor(c.profile_photo, 1)}
                                  alt=""
                                  className="size-full object-cover"
                                />
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="rounded bg-[var(--bg)] border border-[var(--border)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--fg-muted)]">
                                        #{index + 1}
                                      </span>
                                      <h3 className="text-sm sm:text-base font-bold text-[var(--fg)] group-hover:text-[var(--accent)] transition-colors truncate flex items-center gap-1">
                                        <span>{c.user_name || "Contestant Entry"}</span>
                                        {Boolean((c as any).is_verified || (c as any).verified_badge || (c as any).verified_tick) && (
                                          <VerifiedBadge size="xs" />
                                        )}
                                      </h3>
                                      {(c.registration_reference || c.registration_number || c.reg_no) && (
                                        <span className="rounded bg-cyan-500/10 border border-cyan-500/20 px-2 py-0.5 font-mono text-xs font-bold text-cyan-400">
                                          {c.registration_reference || c.registration_number || c.reg_no}
                                        </span>
                                      )}
                                      {c.category && (
                                        <span className="rounded-full bg-violet-500/15 border border-violet-500/30 px-2.5 py-0.5 text-xs font-bold text-violet-300">
                                          {c.category}
                                        </span>
                                      )}
                                      {c.is_present || c.attendance_status === "PRESENT" ? (
                                        <span className={cn(
                                          "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold",
                                          isScored
                                            ? "bg-white/20 border-white/40 text-white"
                                            : "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                                        )}>
                                          <span className={cn("size-2 rounded-full animate-pulse", isScored ? "bg-white" : "bg-emerald-400")} />
                                          ✓ Present (Entry #{index + 1})
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-zinc-800/80 border border-zinc-700 px-2.5 py-0.5 text-xs font-medium text-zinc-400">
                                          Absent
                                        </span>
                                      )}
                                      {Boolean(
                                        (stageCard?.current_performer?.user_email && (c.user_email || "").toLowerCase().trim() === stageCard.current_performer.user_email.toLowerCase().trim()) ||
                                        (c as any).is_current_performer ||
                                        (c as any).on_stage
                                      ) && (
                                          <span className="rounded-full bg-rose-500/20 border border-rose-500/40 px-2.5 py-0.5 text-xs font-extrabold text-rose-300 animate-pulse flex items-center gap-1">
                                            <Radio className="size-3" /> ON STAGE
                                          </span>
                                        )}
                                    </div>
                                    <p className={cn(
                                      "text-xs truncate font-medium",
                                      isScored ? "text-emerald-50/80" : "text-[var(--fg-subtle)]"
                                    )}>
                                      {c.user_email}
                                    </p>
                                  </div>
                                  {isScored ? (
                                    <span className="shrink-0 inline-flex items-center gap-1 rounded-full border border-white/70 bg-white px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wide text-emerald-700 shadow-[0_2px_12px_-2px_rgba(0,0,0,0.35)]">
                                      <CheckCircle2 className="size-3.5" /> Scored
                                    </span>
                                  ) : (
                                    <Badge tone={isSelected ? "brand" : "neutral"} className="shrink-0 text-xs">
                                      {c.status && c.status !== "Submitted" ? c.status : "Awaiting Score"}
                                    </Badge>
                                  )}
                                </div>

                                {/* Performance type tag */}
                                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                  {hasVideo && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 px-2.5 py-0.5 text-xs font-semibold text-rose-400">
                                      <Video className="size-3" /> YouTube Video
                                    </span>
                                  )}
                                  {hasAudio && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-400">
                                      <Music className="size-3" /> MP3 Audio
                                    </span>
                                  )}
                                  {c.parsed_files && c.parsed_files.length > 0 && !hasVideo && !hasAudio && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-cyan-500/15 px-2.5 py-0.5 text-xs font-semibold text-cyan-400">
                                      <FileText className="size-3" /> {c.parsed_files.length} {c.parsed_files.length === 1 ? "file" : "files"}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className={cn(
                              "mt-3 flex items-center justify-between border-t pt-3 text-xs",
                              isScored ? "border-white/20 text-emerald-50/75" : "border-[var(--border)]/60 text-[var(--fg-subtle)]"
                            )}>
                              <span className="flex items-center gap-1.5">
                                <Clock className="size-3.5" />
                                {c.attended_at ? `Checked in: ${new Date(c.attended_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : c.submitted_at ? new Date(c.submitted_at).toLocaleDateString() : "Active Round"}
                              </span>
                              {isScored ? (
                                <span className="inline-flex items-center gap-1.5 font-bold text-white text-xs sm:text-sm">
                                  <CheckCircle2 className="size-4 text-white" />
                                  {c.my_score != null || c.total_score != null ? `${c.my_score ?? c.total_score} pts` : "Scored"}
                                  <span className="text-xs text-emerald-50/70 font-normal">View</span>
                                  <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 font-bold text-[var(--accent)] text-xs sm:text-sm">
                                  Score <ChevronRight className="size-3 transition-transform group-hover:translate-x-0.5" />
                                </span>
                              )}
                            </div>
                          </motion.div>

                          {/* Mobile/tablet: scoring panel appears inline right under
                              the selected contestant ONLY IF it is NOT the live on-stage performer (who is already expanded at the top!) */}
                          {!isDesktop && isSelected && !isStagePerformerActive && (
                            <div ref={mobilePanelRef} className="scroll-mt-20 sm:col-span-2">
                              <AnimatePresence mode="wait">
                                {scoringPanel}
                              </AnimatePresence>
                            </div>
                          )}
                          </Fragment>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Live Scoring Panel — desktop side column (only if not currently active at the top under on-stage performer) */}
                <AnimatePresence mode="wait">
                  {isDesktop && !isStagePerformerActive && scoringPanel}
                </AnimatePresence>
              </div>
            )}

            {/* ── Scoreboard & Standings View (1st, 2nd, 3rd) ── */}
            {/* ══════════ TAB 2: WEBSITE-PARITY LIVE LEADERBOARD & PODIUM ══════════ */}
            {activeTab === "scoreboard" && (
              <div className={cn("flex flex-col gap-6", poppins.variable)}>
                {/* Summary KPIs (dynamically scoped to selected Category/Group) */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4 shadow-sm">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--fg-subtle)]">
                      {selectedCategory === "ALL" ? "Total Contestants" : `${selectedCategory} Group`}
                    </span>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-2xl font-black text-[var(--fg)] tabular-nums">
                        {scoreboardData?.total_contestants ?? 0}
                      </span>
                      <span className="text-xs text-[var(--fg-subtle)]">enrolled</span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 shadow-sm">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-500">
                      Evaluated &amp; Scored
                    </span>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-2xl font-black text-emerald-400 tabular-nums">
                        {scoreboardData?.scored_count ?? 0}
                      </span>
                      <span className="text-xs text-emerald-500/80">ranked</span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 shadow-sm">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-amber-500">
                      Pending Score
                    </span>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-2xl font-black text-amber-400 tabular-nums">
                        {scoreboardData?.pending_count ?? 0}
                      </span>
                      <span className="text-xs text-amber-500/80">remaining</span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--bg-elevated)] p-4 shadow-sm flex items-center justify-between">
                    <div>
                      <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--fg-subtle)]">
                        Top Score
                      </span>
                      <div className="mt-1 flex items-baseline gap-1">
                        <span className="text-2xl font-black text-amber-400 tabular-nums">
                          {scoreboardData?.podium?.first
                            ? Number(scoreboardData.podium.first.points ?? scoreboardData.podium.first.final_score ?? 0).toFixed(2).replace(/\.?0+$/, "")
                            : "—"}
                        </span>
                        {scoreboardData?.podium?.first && <span className="text-xs text-[var(--fg-subtle)]">pts</span>}
                      </div>
                    </div>
                    <Trophy className="size-7 text-amber-400/80 shrink-0" />
                  </div>
                </div>

                {/* ── Website Leaderboard Card Container (1:1 visual parity + Judge score breakdown) ── */}
                <div className="relative mx-auto w-full max-w-[920px] rounded-[28px] border border-[var(--border)] bg-[var(--surface)]/70 pb-8 pt-5 text-[var(--fg)] shadow-xl backdrop-blur-md">
                  {/* Top Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-3 sm:px-6">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Trophy className="size-5 text-amber-400 shrink-0" />
                        <h2 className="text-[19px] font-bold tracking-[-0.3px] text-[var(--fg)] truncate">
                          Live Leaderboard &amp; Standings
                        </h2>
                      </div>
                      <p className="mt-0.5 text-[11.5px] font-medium text-[var(--fg-muted)] truncate">
                        {selectedComp?.title || "Competition"}
                        {roundsData?.rounds?.length > 1 ? ` · Round ${selectedRound}` : ""}
                        {selectedCategory !== "ALL" ? ` · ${selectedCategory} Category` : " · All Categories"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/10 border border-amber-400/25 px-3 py-1 text-[11px] font-bold text-amber-400">
                        <Crown className="size-3.5" /> 1st • 2nd • 3rd
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => selectedComp && loadContestantsForComp(selectedComp._id, selectedRoundRef.current)}
                        className="h-8 gap-1.5 rounded-full px-3 text-xs"
                        disabled={contestantsLoading}
                      >
                        <RefreshCw className={cn("size-3.5", contestantsLoading && "animate-spin")} />
                        <span className="hidden sm:inline">Sync</span>
                      </Button>
                    </div>
                  </div>

                  {/* Category / Group Filter Pills (ALL, Junior, Sub-Junior, Group, etc. — exact Website style) */}
                  {(scoreboardData?.categories?.length ?? 0) > 0 && (
                    <div className="flex items-center gap-[7px] overflow-x-auto px-4 pb-2.5 pt-1 sm:px-6 [scrollbar-width:none]">
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-[var(--fg-subtle)] shrink-0 mr-1">
                        <Filter className="size-3" /> Group:
                      </span>
                      {["ALL", ...(scoreboardData?.categories || [])].map((cat) => {
                        const on = selectedCategory.trim().toLowerCase() === cat.trim().toLowerCase();
                        const cnt =
                          cat === "ALL"
                            ? scoreboardData?.all_total_contestants ?? contestants.length
                            : scoreboardData?.categoryCounts?.[cat] ?? 0;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setSelectedCategory(cat)}
                            className={cn(
                              "flex h-[32px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[12px] font-bold transition active:scale-95",
                              on
                                ? "border-[#FF385C] bg-[#FF385C]/15 text-[#E11D48] dark:text-[#FF385C] shadow-xs"
                                : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)]"
                            )}
                            style={on ? { color: LB_RED } : undefined}
                          >
                            {cat === "ALL" ? "All Groups" : cat}
                            <span className={cn("tabular-nums text-[11px]", on ? "opacity-90 font-extrabold" : "text-[var(--fg-subtle)]")}>
                              {cnt}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Website Search Input */}
                  <div className="px-4 pb-3 pt-1 sm:px-6">
                    <div className="flex h-[48px] items-center gap-2.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] pl-1.5 pr-2 shadow-sm focus-within:border-[#FF385C]/65 focus-within:shadow-[0_0_14px_rgba(255,56,92,0.16)] transition">
                      <span className="grid size-[36px] shrink-0 place-items-center rounded-xl bg-[var(--surface-2)]">
                        <Search className="size-4 text-[var(--fg-muted)]" strokeWidth={2.4} />
                      </span>
                      <input
                        value={scoreboardSearch}
                        onChange={(e) => setScoreboardSearch(e.target.value)}
                        placeholder="Search name, CRG ref, email or group…"
                        aria-label="Search leaderboard contestants"
                        autoComplete="off"
                        className="min-w-0 flex-1 bg-transparent text-[14px] font-medium text-[var(--fg)] caret-[#FF385C] outline-none placeholder:text-[var(--fg-subtle)]"
                      />
                      {scoreboardSearch.trim() ? (
                        <>
                          <span
                            className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-bold"
                            style={{ color: (scoreboardData?.filteredStandings?.length ?? 0) > 0 ? "var(--fg-muted)" : LB_RED }}
                          >
                            {(scoreboardData?.filteredStandings?.length ?? 0) > 0
                              ? `${scoreboardData?.filteredStandings?.length} found`
                              : "No match"}
                          </span>
                          <button
                            type="button"
                            onClick={() => setScoreboardSearch("")}
                            aria-label="Clear leaderboard search"
                            className="grid size-[26px] cursor-pointer place-items-center rounded-full bg-[var(--surface-2)] text-[var(--fg)] hover:bg-[var(--border)]"
                          >
                            <X className="size-[13px]" strokeWidth={2.6} />
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>

                  {/* ── 3D Podium (exact Website Podium3D scoped to the selected group!) ── */}
                  {contestantsLoading && !scoreboardData?.standings?.length ? (
                    <div className="space-y-3.5 px-4 pb-6 pt-2 sm:px-6">
                      <div className="h-[260px] animate-pulse rounded-[22px] bg-[var(--surface-2)]" />
                      <div className="h-[240px] animate-pulse rounded-[22px] bg-[var(--surface-2)]" />
                    </div>
                  ) : !scoreboardData?.podiumProps?.first ? (
                    <div className="mx-4 my-4 flex flex-col items-center rounded-[22px] border border-dashed border-[var(--border-strong)] bg-[var(--surface)]/60 px-6 py-12 text-center sm:mx-6">
                      <Award className="size-11 text-[var(--fg-subtle)] mb-3" />
                      <h3 className="text-base font-bold text-[var(--fg)]">
                        {selectedCategory === "ALL"
                          ? "No Contestants Scored Yet"
                          : `No Scored Contestants in "${selectedCategory}" Yet`}
                      </h3>
                      <p className="mt-1 max-w-md text-xs text-[var(--fg-muted)]">
                        Once judges score contestants in {selectedCategory === "ALL" ? "this round" : `the ${selectedCategory} category`}, the live 1st, 2nd &amp; 3rd podium and judge-wise breakdown appear here automatically.
                      </p>
                      <Button size="sm" onClick={() => setActiveTab("evaluate")} className="mt-4 gap-2">
                        <Gavel className="size-3.5" /> Start Evaluating
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div className="mt-2 px-2">
                        <Podium3D
                          first={scoreboardData.podiumProps.first}
                          second={scoreboardData.podiumProps.second}
                          third={scoreboardData.podiumProps.third}
                          replayKey={`${selectedComp?._id}|${selectedRound}|${selectedCategory}`}
                          maxWidth={560}
                        />
                      </div>

                      {/* Website Spotlight Heading under 3D Podium */}
                      <div
                        className={cn(
                          "relative mb-3 flex flex-col items-center px-5 text-center",
                          isLight ? "mt-3" : "-mt-10 sm:-mt-12"
                        )}
                      >
                        <span
                          className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-0.5 text-[11px] font-bold"
                          style={{ color: isLight ? "#b45309" : LB_GOLD }}
                        >
                          <Sparkles className="size-3" />
                          {selectedCategory === "ALL" ? "Overall Live Standings" : `${selectedCategory} Winners & Standings`}
                        </span>
                        <h3
                          className="mt-1.5 text-[24px] sm:text-[30px] font-extrabold leading-[1.12] tracking-[-0.6px] text-[var(--fg)]"
                          style={{ ...DISPLAY, textShadow: isLight ? "none" : "0 0 8px rgba(0,0,0,0.6)" }}
                        >
                          {selectedCategory === "ALL"
                            ? selectedComp?.title || "Championship Standings"
                            : `${selectedCategory} Leaderboard`}
                        </h3>
                      </div>
                    </>
                  )}

                  {/* ── Ranked Standings List (Website UI + Per-Judge Score Breakdown) ── */}
                  <div className="mt-2 border-t border-[var(--border)]">
                    {scoreboardData?.scoreNote && (
                      <p className="mx-4 mb-2 mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-[11.5px] leading-4 text-[var(--fg-muted)] shadow-xs sm:mx-6">
                        <span className="font-bold text-[var(--fg)]">How it&apos;s scored · </span>
                        {scoreboardData.scoreNote}
                      </p>
                    )}

                    {/* Table Column Header */}
                    <div className="grid grid-cols-[44px_1fr_76px_76px] sm:grid-cols-[48px_1fr_90px_76px_96px] items-center border-b border-[var(--border)] px-4 py-2.5 text-[10.5px] font-bold tracking-[0.8px] text-[var(--fg-subtle)] sm:px-6">
                      <span className="text-center">RANK</span>
                      <span className="pl-2">CONTESTANT &amp; JUDGES&apos; MARKS</span>
                      <span className="pr-2 text-right">SCORE</span>
                      <span className="hidden sm:block pr-2 text-right">VOTES</span>
                      <span className="text-right">ACTION</span>
                    </div>

                    {(scoreboardData?.filteredStandings?.length ?? 0) === 0 ? (
                      <div className="px-6 py-12 text-center text-xs text-[var(--fg-muted)]">
                        {scoreboardSearch.trim()
                          ? "No contestants match your search in this group."
                          : "No contestants enrolled in this group yet."}
                      </div>
                    ) : (
                      <div className="divide-y divide-[var(--border)]">
                        {(scoreboardData?.filteredStandings || []).map((c: any, index: number) => {
                          const rowKey = String(c._id || c.participant_id || c.email || index);
                          const rankNum = c.rank;
                          const judgeDetails: any[] = Array.isArray(c.judge_details) ? c.judge_details : [];
                          const myEmailClean = String(user?.email || "").trim().toLowerCase();
                          const totalPts = Number(c.points ?? c.final_score ?? 0);
                          const judgeAvg = Number(c.judge_score ?? 0);
                          const votesVal = Number(c.audience_votes ?? 0);
                          const hasScoredAny = Boolean(c.is_scored_any || rankNum != null);
                          const isExpanded = expandedJudgeRow === rowKey;
                          const fmtScore = (n: number) =>
                            Number.isInteger(n) ? n.toLocaleString("en-IN") : n.toFixed(2).replace(/\.?0+$/, "");
                          const ringColor = LB_RING[index % LB_RING.length];
                          const myHasScored = Boolean(c.is_scored || c.has_scored || c.my_score != null);

                          return (
                            <div
                              key={rowKey}
                              className={cn(
                                "px-4 py-3 sm:px-6 transition-colors",
                                rankNum === 1 && "bg-amber-500/[0.04]",
                                "hover:bg-[var(--surface-2)]/50"
                              )}
                            >
                              <div className="grid grid-cols-[44px_1fr_76px_76px] sm:grid-cols-[48px_1fr_90px_76px_96px] items-center gap-y-2">
                                {/* Rank Laurel / Number */}
                                <div className="grid place-items-center">
                                  {rankNum && rankNum <= 3 ? (
                                    <RankLaurel rank={rankNum} size={42} medal />
                                  ) : rankNum ? (
                                    <span className="grid size-[30px] place-items-center rounded-full border-[1.5px] border-[var(--border-strong)] bg-[var(--surface-2)] text-[12.5px] font-bold text-[var(--fg)]">
                                      {rankNum}
                                    </span>
                                  ) : (
                                    <span className="grid size-[30px] place-items-center rounded-full border border-dashed border-[var(--border-strong)] text-[11px] font-mono text-[var(--fg-subtle)]">
                                      —
                                    </span>
                                  )}
                                </div>

                                {/* Contestant Info + Inline Judge-by-Judge Points */}
                                <div className="flex min-w-0 items-start gap-2.5 pl-2 pr-2">
                                  <span
                                    className="relative grid size-[38px] shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--surface-2)] mt-0.5"
                                    style={{ border: `2px solid ${ringColor}` }}
                                  >
                                    <img
                                      src={imageFor(c.profile_photo, rankNum ?? index)}
                                      alt=""
                                      className="size-full rounded-full object-cover"
                                    />
                                  </span>

                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[13.5px] font-bold leading-[18px] text-[var(--fg)] break-words">
                                        {c.user_name || c.name || "Contestant"}
                                      </span>
                                      {(c.is_verified || c.verified_badge) && (
                                        <span className="shrink-0">
                                          <VerifiedBadge size="xs" />
                                        </span>
                                      )}
                                      {c.registration_reference && (
                                        <span className="rounded bg-cyan-500/10 border border-cyan-500/20 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-cyan-400">
                                          {c.registration_reference}
                                        </span>
                                      )}
                                      {c.category && (
                                        <span className="rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-2 py-0.5 text-[9.5px] font-semibold text-[var(--fg-muted)]">
                                          {c.category}
                                        </span>
                                      )}
                                      {c.is_advancing && (
                                        <span
                                          className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9.5px] font-bold"
                                          style={{ background: "rgba(34,197,94,0.14)", color: isLight ? "#15803d" : LB_OK }}
                                        >
                                          <ArrowUpRight className="size-[10px]" strokeWidth={3} /> Advancing
                                        </span>
                                      )}
                                    </div>

                                    {/* Judge-by-Judge Points Chips ("কে কাকে কত পয়েন্ট দিয়েছে") */}
                                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                      {judgeDetails.length > 0 ? (
                                        <>
                                          {judgeDetails.map((jd, jIdx) => {
                                            const isYou =
                                              myEmailClean &&
                                              String(jd.judge_email || "").trim().toLowerCase() === myEmailClean;
                                            const jLabel =
                                              jd.judge_name ||
                                              String(jd.judge_email || "Judge").split("@")[0];
                                            return (
                                              <span
                                                key={`${rowKey}-j-${jIdx}`}
                                                className={cn(
                                                  "inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10.5px] font-semibold",
                                                  isYou
                                                    ? "border-violet-500/40 bg-violet-500/15 text-violet-300"
                                                    : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg-muted)]"
                                                )}
                                                title={jd.judge_email || jLabel}
                                              >
                                                <Gavel className="size-2.5 shrink-0 opacity-80" />
                                                <span className="truncate max-w-[110px]">
                                                  {jLabel}
                                                  {isYou ? " (You)" : ""}:
                                                </span>
                                                <span className="font-mono font-bold text-[var(--fg)]">
                                                  {fmtScore(Number(jd.total_score ?? 0))}
                                                </span>
                                              </span>
                                            );
                                          })}
                                          <button
                                            type="button"
                                            onClick={() => setExpandedJudgeRow(isExpanded ? null : rowKey)}
                                            className="inline-flex cursor-pointer items-center gap-0.5 rounded-md border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--fg-subtle)] hover:text-[var(--fg)] transition"
                                          >
                                            {isExpanded ? (
                                              <>Hide <ChevronUp className="size-2.5" /></>
                                            ) : (
                                              <>Criteria <ChevronDown className="size-2.5" /></>
                                            )}
                                          </button>
                                        </>
                                      ) : myHasScored && c.my_score != null ? (
                                        <span className="inline-flex items-center gap-1 rounded-lg border border-violet-500/40 bg-violet-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-violet-300">
                                          <Gavel className="size-2.5" /> You: <strong className="font-mono">{fmtScore(Number(c.my_score))}</strong> pts
                                        </span>
                                      ) : (
                                        <span className="text-[10.5px] italic text-[var(--fg-subtle)]">
                                          Awaiting judges&apos; evaluation
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {/* Final Score + Judge Avg */}
                                <div className="pr-2 text-right">
                                  {hasScoredAny ? (
                                    <>
                                      <p className="text-[14px] font-extrabold tabular-nums text-[var(--fg)]">
                                        {fmtScore(totalPts)}
                                      </p>
                                      {judgeAvg > 0 && judgeAvg !== totalPts && (
                                        <p className="text-[10px] font-mono text-[var(--fg-subtle)] tabular-nums">
                                          J: {fmtScore(judgeAvg)}
                                        </p>
                                      )}
                                    </>
                                  ) : (
                                    <span className="text-[11px] font-semibold text-[var(--fg-subtle)]">Pending</span>
                                  )}
                                </div>

                                {/* Audience Votes */}
                                <div className="hidden sm:flex justify-end pr-2">
                                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] px-2.5 py-[3px] text-[11px] font-bold text-[var(--fg-muted)] tabular-nums">
                                    <Heart className="size-3" /> {fmtScore(votesVal)}
                                  </span>
                                </div>

                                {/* Score / View Action */}
                                <div className="flex justify-end">
                                  {!c._leaderboardOnly ? (
                                    <Button
                                      variant={myHasScored ? "outline" : "accent"}
                                      size="sm"
                                      onClick={() => {
                                        setActiveContestant(c);
                                        setActiveTab("evaluate");
                                      }}
                                      className="h-7 gap-1 px-2.5 text-[11px]"
                                    >
                                      {myHasScored ? "View" : "Score"}
                                      <ChevronRight className="size-3" />
                                    </Button>
                                  ) : (
                                    <span className="text-[10.5px] text-[var(--fg-subtle)]">—</span>
                                  )}
                                </div>
                              </div>

                              {/* Expanded Criteria & Feedback Breakdown across all Judges */}
                              {isExpanded && judgeDetails.length > 0 && (
                                <div className="mt-2.5 ml-[52px] sm:ml-[56px] rounded-xl border border-[var(--border)] bg-[var(--bg)]/80 p-3 space-y-2.5">
                                  {judgeDetails.map((jd, jIdx) => {
                                    const critEntries =
                                      jd.scores && typeof jd.scores === "object" ? Object.entries(jd.scores) : [];
                                    const isYou =
                                      myEmailClean &&
                                      String(jd.judge_email || "").trim().toLowerCase() === myEmailClean;
                                    return (
                                      <div key={`${rowKey}-exp-${jIdx}`} className="flex flex-col gap-1.5 border-b last:border-b-0 border-[var(--border)]/60 pb-2 last:pb-0">
                                        <div className="flex items-center justify-between gap-2 text-xs">
                                          <span className="font-bold text-[var(--fg)] flex items-center gap-1.5">
                                            <User className="size-3 text-violet-400" />
                                            {jd.judge_name || jd.judge_email}
                                            {isYou && (
                                              <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-violet-300">
                                                You
                                              </span>
                                            )}
                                          </span>
                                          <span className="font-mono font-black text-emerald-400">
                                            {fmtScore(Number(jd.total_score ?? 0))} pts
                                          </span>
                                        </div>
                                        {critEntries.length > 0 && (
                                          <div className="flex flex-wrap gap-1.5">
                                            {critEntries.map(([critName, critVal]) => (
                                              <span
                                                key={critName}
                                                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 text-[10px] text-[var(--fg-muted)]"
                                              >
                                                <span>{critName}:</span>
                                                <strong className="text-[var(--fg)] font-mono">{String(critVal)}</strong>
                                              </span>
                                            ))}
                                          </div>
                                        )}
                                        {jd.comments && (
                                          <p className="text-[11px] italic text-[var(--fg-muted)]">
                                            &ldquo;{jd.comments}&rdquo;
                                          </p>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* ── Session PIN Modal ── */}
      <AnimatePresence>
        {showPinModal && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md rounded-3xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6 shadow-2xl"
            >
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-[var(--accent)]">
                  <Lock className="size-5" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-[var(--fg)]">Unlock Live Judging Session</h3>
                  <p className="text-xs text-[var(--fg-muted)]">
                    Enter the session PIN provided by stage coordinators.
                  </p>
                </div>
              </div>

              {pinError && (
                <div className="mt-4 rounded-xl border border-[var(--error)]/30 bg-[color-mix(in_srgb,var(--error)_8%,transparent)] p-3 text-xs text-[var(--error)]">
                  {pinError}
                </div>
              )}

              <form onSubmit={handleVerifyPin} className="mt-5 flex flex-col gap-4">
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  value={sessionPin}
                  onChange={(e) => setSessionPin(e.target.value)}
                  placeholder="PIN code (e.g. 1234)"
                  className="h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] text-center font-mono text-xl tracking-[0.4em] text-[var(--fg)] focus:border-[var(--accent)] focus:outline-none"
                  autoFocus
                />

                <div className="flex items-center justify-end gap-3 pt-2">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setShowPinModal(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" size="md" loading={pinVerifying}>
                    Verify & Unlock
                  </Button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── COI Modal ── */}
      <AnimatePresence>
        {showCoiModal && (
          <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md rounded-3xl border border-[var(--border)] bg-[var(--bg-elevated)] p-6 shadow-2xl"
            >
              <h3 className="text-base font-bold text-[var(--fg)]">Conflict of Interest (COI)</h3>
              <p className="mt-1 text-xs text-[var(--fg-muted)]">
                If you personally know or mentor this contestant, state your reason to excuse yourself from scoring this entry.
              </p>

              <textarea
                rows={3}
                value={coiReason}
                onChange={(e) => setCoiReason(e.target.value)}
                placeholder="Reason for skipping (e.g., student of my academy, relative, etc.)"
                className="mt-4 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-xs text-[var(--fg)] focus:border-[var(--accent)] focus:outline-none"
              />

              <div className="mt-4 flex items-center justify-end gap-3">
                <Button type="button" variant="ghost" size="sm" onClick={() => setShowCoiModal(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  loading={skipping}
                  onClick={handleSkipContestant}
                  disabled={!coiReason.trim()}
                  className="bg-[var(--error)] hover:bg-[var(--error)]/90"
                >
                  Confirm COI Skip
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
