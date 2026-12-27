"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Trophy, Calendar, Gavel, Upload, CheckCircle2, AlertCircle, ListChecks,
  ShieldCheck, LogIn, Loader2, Heart, Crown, FileUp, Link2, Film, Music, X,
  Radio, ArrowRight, Award, ExternalLink, Sparkles, MessageSquare, Play, Pause,
  CreditCard, Banknote, Zap, Clock, Users, Mic, Youtube, HardDrive, Lock, Layers,
  Share2, MapPin, Search, Ticket, Copy, Check, Image as ImageIcon
} from "lucide-react";
import { Reveal, StaggerGroup, StaggerItem } from "@/components/motion/Reveal";
import { SectionLabel, Badge } from "@/components/ui/Primitives";
import { useAuth, scrollPageTo } from "@/components/motion/Providers";
import FormattedDescription from "@/components/ui/FormattedDescription";
import { competeApi, profileApi, publicApi, certificatesApi, sanitizePublicEnv } from "@/lib/api";
import { imageFor, formatEventDate, formatINR, cn, getValidRazorpayOrderId, formatRazorpayContact, getRazorpayDisplayConfig } from "@/lib/utils";
import { getCompetitionLifecycle, isArtImageCompetition, isVoteOnlyCompetition } from "@/lib/competition-lifecycle";
import VerifiedBadge from "@/components/ui/VerifiedBadge";
import ShareCompetitionModal from "@/components/events/ShareCompetitionModal";
import PublicSubmissionsGallery, {
  classifyEntryMedia,
  getPlayableVideoUrl,
} from "@/components/events/PublicSubmissionsGallery";

type RulesObj = {
  terms_and_conditions?: string;
  eligibility_requirements?: string;
  submission_guidelines?: string;
  disqualification_rules?: string;
  prize_information?: string;
};

type Field = {
  name: string;
  label?: string;
  required?: boolean;
  type?: string;
  description?: string;
  allowed_formats?: string[];
  max_size_mb?: number;
};

type Comp = {
  _id?: string;
  id?: string;
  title?: string;
  name?: string;
  description?: string;
  prize?: string;
  rules?: string | RulesObj;
  category?: string;
  categories?: any[];
  type?: string;
  status?: string;
  start_date?: string;
  end_date?: string;
  start_time?: string;
  time?: string;
  end_time?: string;
  registration_start_date?: string;
  registration_deadline?: string;
  submission_deadline?: string;
  min_age?: number;
  max_age?: number;
  participation_fee?: number;
  fee?: number;
  currency?: string;
  voting_status?: "OPEN" | "CLOSED" | "ENDED" | "UPCOMING";
  voting_duration_days?: number | null;
  voting_time?: number | null;
  voting_starts_at?: string | null;
  voting_ends_at?: string | null;
  voting_remaining_seconds?: number | null;
  can_vote?: boolean;
  can_publish_submissions?: boolean;
  submissions_published_at?: string | null;
  judging_status?: "OPEN" | "CLOSED";
  result_status?: "PENDING" | "APPROVED" | "PUBLISHED";
  results_published?: boolean;
  results_published_at?: string;
  audience_voting_enabled?: boolean;
  judge_scoring_enabled?: boolean;
  judging_criteria?: { name: string; max_score?: number; weight?: number; description?: string }[];
  allow_file_upload?: boolean;
  allow_image_upload?: boolean;
  allow_video_link?: boolean;
  allow_video_upload?: boolean;
  allow_audio_upload?: boolean;
  submissions_published?: boolean;
  gallery_published?: boolean;
  public_voting_gallery_enabled?: boolean;
  submission_formats?: string[];
  submission_format_config?: any;
  dynamic_submission_fields?: Field[];
};

type Row = {
  rank?: number;
  category_rank?: number;
  name?: string;
  participant_id?: string;
  email?: string;
  profile_photo?: string;
  category?: string;
  audience_votes?: number;
  raw_audience_votes?: number;
  judge_score?: number;
  raw_judge_score?: number;
  final_score?: number;
  points?: number;
  is_verified?: boolean;
  verified_badge?: boolean;
  is_advancing?: boolean;
  round_status?: string;
};

const nf = (n?: number) => new Intl.NumberFormat("en-IN").format(Math.round(Number(n ?? 0)));
const handle = (r: Row) =>
  "@" + ((r.email || r.participant_id || r.name || "player").split("@")[0].replace(/\s+/g, "_").toLowerCase());

const ALLOWED_AUDIO_EXTENSIONS = [
  ".mp3", ".wav", ".wave", ".m4a", ".m4b", ".m4r", ".aac", ".flac", ".ogg", ".oga",
  ".wma", ".opus", ".amr", ".awb", ".aiff", ".aif", ".caf",
  ".3gp", ".3gpp", ".3g2", ".weba", ".webm", ".mka", ".mpga", ".mp2", ".mid", ".midi",
];

const CONVERTIBLE_VIDEO_EXTENSIONS = [
  ".mp4", ".m4v", ".mov", ".avi", ".mkv", ".flv", ".wmv",
  ".mpeg", ".mpg", ".mpe", ".mpv", ".m2v", ".mpeg4", ".qt",
  ".ts", ".mts", ".m2ts", ".vob", ".ogv", ".ogm",
  ".rmvb", ".rm", ".asf", ".divx", ".f4v", ".mxf",
];

const DIRECT_VIDEO_EXTENSIONS = [
  ...CONVERTIBLE_VIDEO_EXTENSIONS,
  ".webm", ".3gp", ".3gpp", ".3g2",
];

const IMAGE_UPLOAD_EXTENSIONS = [
  ".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif",
  ".heic", ".heif", ".dng",
  ".cr2", ".cr3", ".nef", ".nrw", ".arw", ".srf", ".sr2", ".raf", ".orf", ".rw2", ".pef",
  ".svg", ".ai", ".eps", ".pdf", ".fig", ".psd", ".psb", ".xcf", ".kra", ".afphoto", ".afdesign",
  ".tiff", ".tif", ".bmp", ".ico", ".icns", ".tga", ".targa", ".exr", ".hdr", ".jxl", ".wbmp",
];

const BROWSER_PREVIEW_IMAGE_EXT_RE = /\.(jpg|jpeg|png|webp|avif|gif|svg|bmp|ico)$/i;
const IMAGE_UPLOAD_ACCEPT = ["image/*", ...IMAGE_UPLOAD_EXTENSIONS].join(",");

type ResolvedFieldKind = "image" | "video_upload" | "video_hybrid" | "link" | "audio" | "dual_av" | "document";

function classifySubmissionField(f: Field, comp: Comp): ResolvedFieldKind {
  const fType = String(f.type || "URL").toUpperCase();
  const rawName = String(f.name || f.label || "");
  const nameLower = rawName.toLowerCase();
  const fmts = Array.isArray(f.allowed_formats) ? f.allowed_formats.map((x) => String(x).toLowerCase()) : [];

  if (fType === "URL" || fType === "PORTFOLIO_LINK") {
    return "link";
  }
  if (fType === "IMAGE") {
    return "image";
  }
  if (fType === "AUDIO") {
    return "audio";
  }
  if (fType === "VIDEO") {
    const hasVideoExts = fmts.some((x) =>
      ["mp4", "mov", "avi", "mkv", "webm", "m4v", "mpeg", "3gp", "flv", "wmv"].includes(x)
    );
    const hasYoutube = fmts.includes("youtube");
    const compAllowsVideoUpload = Boolean(
      comp.allow_video_upload ||
        comp.submission_format_config?.allow_video_upload ||
        comp.submission_formats?.includes("VIDEO_UPLOAD")
    );
    if ((hasVideoExts && hasYoutube) || (compAllowsVideoUpload && nameLower === "video_link")) {
      return "video_hybrid";
    }
    if (hasVideoExts || nameLower.includes("video_file") || nameLower.includes("upload") || (compAllowsVideoUpload && fmts.length === 0)) {
      return "video_upload";
    }
    return "link";
  }

  const isDualAv = nameLower.includes("video") && nameLower.includes("audio");
  if (isDualAv) return "dual_av";
  if (/audio|mp3|vocal|song|music|track|sound|singing/i.test(rawName)) return "audio";
  if (/drive|youtube|link|url/i.test(rawName)) return "link";
  if (comp.allow_image_upload && (/art|image|photo|picture|drawing/i.test(rawName) || fType === "FILE")) {
    return "image";
  }
  return "document";
}

function parseAgeRange(cat: any): { minAge: number | null; maxAge: number | null; label: string } {
  if (!cat) return { minAge: null, maxAge: null, label: "Open for all ages" };
  const catName = String(cat?.name || (typeof cat === "string" ? cat : "")).trim();
  let minAge: number | null = cat.min_age != null && cat.min_age !== "" && !isNaN(Number(cat.min_age)) ? Number(cat.min_age) : null;
  let maxAge: number | null = cat.max_age != null && cat.max_age !== "" && !isNaN(Number(cat.max_age)) ? Number(cat.max_age) : null;

  const ageLimitStr = String(cat.age_limit || cat.age_range || (typeof cat === "string" ? cat : "")).trim();

  // Explicit open age markers
  if (ageLimitStr && /open|all\s*ages?|any/i.test(ageLimitStr)) {
    return { minAge: null, maxAge: null, label: "Open for all ages" };
  }

  // Detect legacy default bug where Group was mistakenly assigned 8-14
  const isGroup = catName.toLowerCase() === "group";
  const desc = String(cat.description || "").trim();
  const descIsGroupSize = desc && (/^\s*\d+\s*-\s*\d+\s*$/.test(desc) || /members|contestants|performers/i.test(desc));
  if (isGroup && (descIsGroupSize || (minAge === 8 && maxAge === 14 && !/years|yrs|age/i.test(desc)))) {
    return { minAge: null, maxAge: null, label: "Open for all ages" };
  }

  if ((minAge == null || maxAge == null) && ageLimitStr) {
    const s = ageLimitStr.toLowerCase();
    const m = s.match(/(\d{1,2})\s*(?:-|to|\.\.|and)\s*(\d{1,2})/);
    if (m) {
      const v1 = parseInt(m[1], 10);
      const v2 = parseInt(m[2], 10);
      minAge = Math.min(v1, v2);
      maxAge = Math.max(v1, v2);
    } else {
      const mPlus = s.match(/(\d{1,2})\s*\+|above\s*(\d{1,2})|min\s*(\d{1,2})/);
      if (mPlus) {
        minAge = parseInt(mPlus[1] || mPlus[2] || mPlus[3], 10);
      }
    }
  }

  let label = "Open for all ages";
  if (minAge != null && maxAge != null) {
    label = `${minAge} to ${maxAge} years`;
  } else if (minAge != null) {
    label = `${minAge}+ years`;
  } else if (maxAge != null) {
    label = `Up to ${maxAge} years`;
  }

  return { minAge, maxAge, label };
}

function calculateAgeFromDob(dobStr: string): number {
  if (!dobStr) return -1;
  let y = 0, m = 0, d = 0;
  const s = String(dobStr).trim();
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    y = parseInt(isoMatch[1], 10);
    m = parseInt(isoMatch[2], 10) - 1;
    d = parseInt(isoMatch[3], 10);
  } else {
    const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmyMatch) {
      d = parseInt(dmyMatch[1], 10);
      m = parseInt(dmyMatch[2], 10) - 1;
      y = parseInt(dmyMatch[3], 10);
    } else {
      const parsed = new Date(s);
      if (isNaN(parsed.getTime())) return -1;
      y = parsed.getFullYear();
      m = parsed.getMonth();
      d = parsed.getDate();
    }
  }
  const today = new Date();
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() - m;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age--;
  }
  return age >= 0 ? age : -1;
}

function checkEligibility(cat: any, dobStr: string): {
  eligible: boolean;
  age: number;
  minAge: number | null;
  maxAge: number | null;
  label: string;
  reason: string;
} {
  const { minAge, maxAge, label } = parseAgeRange(cat);
  const age = calculateAgeFromDob(dobStr);
  const catName = cat?.name || (typeof cat === "string" ? cat : "Category");

  if (minAge == null && maxAge == null) {
    return {
      eligible: true,
      age: age >= 0 ? age : 0,
      minAge: null,
      maxAge: null,
      label,
      reason: "Open for all ages.",
    };
  }

  if (age < 0) {
    return {
      eligible: false,
      age: -1,
      minAge,
      maxAge,
      label,
      reason: `Please enter participant's Date of Birth to verify eligibility (${label}).`,
    };
  }

  if (minAge != null && age < minAge) {
    return {
      eligible: false,
      age,
      minAge,
      maxAge,
      label,
      reason: `Ineligible: Age ${age} yrs is below minimum requirement of ${minAge} yrs for ${catName} (${label}).`,
    };
  }

  if (maxAge != null && age > maxAge) {
    return {
      eligible: false,
      age,
      minAge,
      maxAge,
      label,
      reason: `Ineligible: Age ${age} yrs exceeds maximum limit of ${maxAge} yrs for ${catName} (${label}).`,
    };
  }

  return {
    eligible: true,
    age,
    minAge,
    maxAge,
    label,
    reason: `Age ${age} yrs is verified & eligible for ${catName} (${label}).`,
  };
}

/**
 * High-contrast registration pass card highlighting the contestant's confirmation code
 * so mobile screenshots and venue reception verification are effortless.
 */
function RegistrationPassHighlight({
  reference,
  compact = false,
}: {
  reference: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(reference);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored cleanly on restricted webviews
    }
  };

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border border-emerald-400/40 bg-gradient-to-br from-emerald-950/90 via-slate-950/95 to-indigo-950/90 shadow-lg shadow-emerald-950/30",
        compact ? "px-3.5 py-2.5" : "px-4 py-3.5 sm:px-5 sm:py-4"
      )}
    >
      <div className="pointer-events-none absolute -right-6 -top-6 size-24 rounded-full bg-emerald-400/15 blur-2xl" />
      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
            <span
              className={cn(
                "font-bold uppercase tracking-[0.16em] text-emerald-300/95",
                compact ? "text-[9.5px]" : "text-[10px] sm:text-[11px]"
              )}
            >
              Your Confirmation Number
            </span>
          </div>
          <p
            className={cn(
              "mt-1 font-mono font-black text-white whitespace-nowrap select-all tracking-[0.12em]",
              compact ? "text-base sm:text-lg" : "text-xl sm:text-2xl md:text-[26px]"
            )}
          >
            {reference}
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          aria-label="Copy confirmation number"
          className={cn(
            "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border font-bold transition-all active:scale-95",
            compact ? "px-2.5 py-1.5 text-[10.5px]" : "px-3 py-2 text-xs",
            copied
              ? "border-emerald-400/60 bg-emerald-500/25 text-emerald-200"
              : "border-white/15 bg-white/10 text-white/90 hover:border-emerald-400/50 hover:bg-emerald-500/20"
          )}
        >
          {copied ? <Check className="size-3.5 text-emerald-300" /> : <Copy className="size-3.5 text-emerald-300" />}
          <span>{copied ? "Copied!" : "Copy ID"}</span>
        </button>
      </div>
    </div>
  );
}

export default function CompetitionDetail({
  comp: ssrComp,
  initialLeaderboard,
}: {
  comp: Comp;
  initialLeaderboard: Row[];
}) {
  // Client-side refetch to always get fresh competition data (categories, settings, etc.)
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const [liveComp, setLiveComp] = useState<Comp | null>(null);
  const comp = liveComp || ssrComp;
  const id = comp._id || comp.id || "";
  const { user, loading } = useAuth();
  const router = useRouter();
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    const cid = ssrComp._id || ssrComp.id;
    if (!cid) return;
    publicApi.competition(cid).then((fresh: any) => {
      if (fresh && (fresh._id || fresh.id)) setLiveComp(fresh);
    }).catch(() => {});
  }, [ssrComp._id, ssrComp.id]);

  // Resolve dynamic submission fields matching configured requirements
  const fields = useMemo(() => {
    if (Array.isArray(comp.dynamic_submission_fields) && comp.dynamic_submission_fields.length > 0) {
      return comp.dynamic_submission_fields;
    }
    const list: Field[] = [];
    if (comp.allow_image_upload || (comp.submission_formats && comp.submission_formats.includes("IMAGE"))) {
      list.push({
        name: "artwork_image",
        label: "Artwork / Image Upload",
        type: "IMAGE",
        required: true,
        allowed_formats: [
          "jpg", "jpeg", "png", "webp", "avif", "gif",
          "heic", "heif", "dng",
          "cr2", "cr3", "nef", "nrw", "arw", "srf", "sr2", "raf", "orf", "rw2", "pef",
          "svg", "ai", "eps", "pdf", "fig", "psd", "psb", "xcf", "kra", "afphoto", "afdesign",
          "tiff", "tif", "bmp", "ico", "icns", "tga", "targa", "exr", "hdr", "jxl", "wbmp",
        ].map((x) => x.replace(/^\./, "")),
        max_size_mb: 25,
        description: "Upload your drawing or artwork image",
      });
    }
    if (comp.allow_video_upload || (comp.submission_formats && comp.submission_formats.includes("VIDEO_UPLOAD"))) {
      list.push({
        name: "video_file",
        label: "Performance Video File",
        type: "VIDEO",
        required: !comp.allow_video_link,
        allowed_formats: ["mp4", "mov", "avi", "mkv", "webm", "m4v", "mpeg", "wmv", "flv", "3gp", "rmvb", "asf", "divx", "f4v", "mxf"],
        max_size_mb: 95,
        description: "Upload your performance video file (MP4, MOV, AVI, MKV, WEBM, WMV, FLV, RMVB, MXF, up to 95 MB)",
      });
    }
    if (comp.allow_video_link || (comp.submission_formats && comp.submission_formats.includes("VIDEO_LINK"))) {
      list.push({
        name: "Performance Link",
        label: "YouTube / Drive Video Link",
        type: "URL",
        required: !comp.allow_video_upload,
        allowed_formats: ["youtube", "drive", "url"],
        description: "Submit public YouTube video or Google Drive link",
      });
    }
    if (comp.allow_audio_upload || (comp.submission_formats && comp.submission_formats.includes("AUDIO"))) {
      list.push({
        name: "Audition Audio File",
        label: "Audio / Music Track",
        type: "AUDIO",
        required: true,
        allowed_formats: ["mp3", "wav", "m4a", "aac", "ogg", "opus", "flac", "amr", "wma", "aiff"],
        max_size_mb: 25,
        description: "Upload any audio or music file (MP3, WAV, M4A, AAC, OGG, OPUS, WhatsApp Audio, etc.)",
      });
    }
    if (
      !comp.allow_image_upload &&
      (comp.allow_file_upload || (comp.submission_formats && comp.submission_formats.includes("FILE")))
    ) {
      list.push({
        name: "Portfolio / Work Document",
        label: "Portfolio Document / Photos",
        type: "DOCUMENT",
        required: true,
        allowed_formats: ["pdf", "docx", "png", "jpg", "jpeg", "webp", "zip", "mp4", "mov"],
        max_size_mb: 25,
        description: "Upload portfolio document, images, or videos",
      });
    }
    if (list.length === 0) {
      list.push({
        name: "Performance Link",
        label: "YouTube / Drive Video Link",
        type: "URL",
        required: true,
      });
    }
    return list;
  }, [comp]);

  const [step, setStep] = useState<"register" | "submit" | "done">("register");
  const [isEditingSubmission, setIsEditingSubmission] = useState(false);
  const [checkingEnrollment, setCheckingEnrollment] = useState(false);
  const [enrollmentInfo, setEnrollmentInfo] = useState<{
    reference?: string;
    registered_at?: string;
    submission_id?: string;
    submission_files?: Record<string, string>;
    submission_url?: string | null;
    audio_url?: string | null;
    video_url?: string | null;
    title?: string | null;
    description?: string | null;
    submitted_at?: string;
    updated_at?: string | null;
    rank?: number;
    score?: number;
    payment_method?: string;
    cash_payment?: boolean;
    cash_status?: string;
    category?: string;
    current_round?: number;
    current_round_name?: string;
    total_rounds?: number;
    qualified_rounds?: number[];
    round_status?: string;
    is_qualified_for_current_round?: boolean;
    can_submit?: boolean;
  } | null>(null);

  const [roundsData, setRoundsData] = useState<any | null>(null);
  const roundsDataRef = useRef<any | null>(null);
  useEffect(() => {
    roundsDataRef.current = roundsData;
  }, [roundsData]);

  useEffect(() => {
    if (!id) return;
    publicApi.rounds(id).then(setRoundsData).catch(() => setRoundsData(null));
  }, [id]);

  const availableCategories = useMemo(() => {
    if (Array.isArray(comp.categories) && comp.categories.length > 0) {
      return comp.categories.map((c: any) => (typeof c === "string" ? { name: c } : c));
    }
    if (comp.category && typeof comp.category === "string" && comp.category.trim()) {
      return [{ name: comp.category.trim() }];
    }
    return [];
  }, [comp.categories, comp.category]);

  const [selectedCategory, setSelectedCategory] = useState<string>("");

  useEffect(() => {
    if (!selectedCategory && availableCategories.length > 0) {
      setSelectedCategory(availableCategories[0]?.name || "");
    }
    // Reset selection if current selection no longer exists in available categories
    if (selectedCategory && availableCategories.length > 0) {
      const exists = availableCategories.some((c: any) => (c.name || c) === selectedCategory);
      if (!exists) setSelectedCategory(availableCategories[0]?.name || "");
    }
  }, [availableCategories, selectedCategory]);
  const [paymentMode, setPaymentMode] = useState<"ONLINE" | "CASH">("ONLINE");
  const [rulesAccepted, setRulesAccepted] = useState(true);
  const [participantDob, setParticipantDob] = useState<string>("");

  useEffect(() => {
    if (user?.date_of_birth && !participantDob) {
      setParticipantDob(String(user.date_of_birth).slice(0, 10));
    }
  }, [user?.date_of_birth, participantDob]);

  const selectedCatObj = useMemo(() => {
    return availableCategories.find((c: any) => (c.name || c) === selectedCategory) || null;
  }, [availableCategories, selectedCategory]);

  const selectedCatEligibility = useMemo(() => {
    if (!selectedCatObj) return { eligible: true, age: -1, minAge: null, maxAge: null, label: "Open", reason: "" };
    return checkEligibility(selectedCatObj, participantDob);
  }, [selectedCatObj, participantDob]);

  const matchingCategory = useMemo(() => {
    if (!participantDob) return null;
    return availableCategories.find((c: any) => checkEligibility(c, participantDob).eligible) || null;
  }, [availableCategories, participantDob]);

  const activeCategoryFee = useMemo(() => {
    if (
      selectedCatObj &&
      selectedCatObj.price !== undefined &&
      selectedCatObj.price !== null &&
      !isNaN(Number(selectedCatObj.price))
    ) {
      return Math.max(0, Number(selectedCatObj.price));
    }
    return Math.max(0, Number(comp.participation_fee ?? comp.fee ?? 0));
  }, [selectedCatObj, comp.participation_fee, comp.fee]);

  const [entryModes, setEntryModes] = useState<Record<string, "file" | "link">>({});
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [links, setLinks] = useState<Record<string, string>>({});
  const [submissionTitle, setSubmissionTitle] = useState("");
  const [submissionDescription, setSubmissionDescription] = useState("");
  const [galleryRefreshKey, setGalleryRefreshKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  const initialRowsList: Row[] =
    Array.isArray(initialLeaderboard) && initialLeaderboard.length > 0
      ? initialLeaderboard.map((r: any) => ({
          ...r,
          audience_votes: r.audience_votes ?? r.raw_audience_votes ?? 0,
          final_score: r.final_score,
          is_verified: Boolean(r.is_verified || r.verified_badge || r.verified_tick),
          verified_badge: Boolean(r.is_verified || r.verified_badge || r.verified_tick),
        }))
      : [];

  const initialScorePub = Boolean((comp as any)?.score_visible_for_public ?? comp?.results_published ?? false);
  const [rows, setRows] = useState<Row[]>(initialScorePub ? initialRowsList : []);
  const [leaderboardRound, setLeaderboardRound] = useState<number>(
    Number((comp as any)?.current_round ?? 1) || 1
  );
  const [lbLoading, setLbLoading] = useState<boolean>(false);
  const lbCacheRef = useRef<
    Map<number, { rows: Row[]; categoryLeaderboards: Record<string, any[]>; isScorePublic: boolean }>
  >(new Map());
  const lbReqIdRef = useRef(0);
  const [leaderboardCategory, setLeaderboardCategory] = useState<string>("ALL");
  const [showAllLeaderboard, setShowAllLeaderboard] = useState(false);
  const [categoryLeaderboards, setCategoryLeaderboards] = useState<Record<string, any[]>>({});
  const [isScorePublic, setIsScorePublic] = useState<boolean>(initialScorePub);
  const [voted, setVoted] = useState<Set<string>>(new Set());
  const [paidVoted, setPaidVoted] = useState<Set<string>>(new Set());
  const [votingId, setVotingId] = useState<string | null>(null);
  const [userCert, setUserCert] = useState<any | null>(null);
  const [downloadingCert, setDownloadingCert] = useState(false);

  // Live stage tracking & lineup
  const [stageData, setStageData] = useState<any | null>(null);
  const [showLineupModal, setShowLineupModal] = useState(false);
  const [lineupCategory, setLineupCategory] = useState<string>("ALL");
  const [lineupSearch, setLineupSearch] = useState("");
  const [lineupStatusFilter, setLineupStatusFilter] = useState<"ALL" | "PRESENT" | "WAITING">("ALL");
  const myLineupRowRef = useRef<HTMLDivElement | null>(null);

  const scrollToMyLineupRow = useCallback(() => {
    setLineupSearch("");
    setLineupStatusFilter("ALL");
    setLineupCategory("ALL");
    setTimeout(() => {
      myLineupRowRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 120);
  }, []);

  // On phones the registration panel sits below the long details column. When a
  // step change (register → upload → done) swaps its content for a shorter one,
  // the browser stays clamped far below it, so bring the panel's top back into
  // view. On desktop the panel is sticky and already visible, so this is a no-op.
  const revealRegisterPanel = useCallback(() => {
    if (typeof window === "undefined") return;
    const run = () => {
      const el = document.getElementById("register-action");
      if (!el) return;
      const top = el.getBoundingClientRect().top;
      if (top >= 72 && top <= window.innerHeight * 0.6) return;
      scrollPageTo(window.scrollY + top - 96);
    };
    requestAnimationFrame(() => requestAnimationFrame(run));
    window.setTimeout(run, 160);
  }, []);

  const loadStageData = useCallback(async () => {
    if (!id) return;
    try {
      const data = await publicApi.liveStage(id);
      setStageData(data);
    } catch {
      // Ignored if stage not initialized
    }
  }, [id]);

  const isStageCandidate = Boolean(
    comp.status === "ONGOING" ||
    (comp as any).is_live ||
    stageData?.has_active_performer
  );
  const isCompClosedOrVoteOnly = Boolean(
    comp.status === "COMPLETED" ||
    comp.status === "CANCELLED" ||
    comp.results_published ||
    comp.result_status === "PUBLISHED" ||
    comp.judge_scoring_enabled === false
  );

  useEffect(() => {
    if (!id) return;
    // Skip idle live-stage requests on completed/results-published/vote-only competitions
    if (!isStageCandidate && isCompClosedOrVoteOnly) return;
    loadStageData();
  }, [id, loadStageData, isStageCandidate, isCompClosedOrVoteOnly]);

  useEffect(() => {
    // Poll only when a performer/stage is genuinely live (SSE handles real-time updates)
    if (!isStageCandidate) return;
    const interval = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        loadStageData();
      }
    }, 20000);
    return () => clearInterval(interval);
  }, [loadStageData, isStageCandidate]);

  // Next performer waiting in wings for the live broadcast ticker
  const nextInWings = useMemo(() => {
    if (!stageData?.has_active_performer || !stageData?.current_performer || !Array.isArray(stageData?.lineup)) {
      return null;
    }
    const currentEmail = (stageData.current_performer.user_email || "").toLowerCase().trim();
    const currentRef = (stageData.current_performer.registration_reference || "").toLowerCase().trim();
    const idx = stageData.lineup.findIndex((p: any) => {
      const pEmail = (p.user_email || "").toLowerCase().trim();
      const pRef = (p.registration_reference || "").toLowerCase().trim();
      return (currentEmail && pEmail === currentEmail) || (currentRef && pRef === currentRef);
    });
    if (idx !== -1) {
      return stageData.lineup.slice(idx + 1).find((p: any) => p.stage_status !== "COMPLETED") || null;
    }
    return stageData.lineup.find((p: any) => p.stage_status !== "COMPLETED" && p.stage_status !== "ON_STAGE") || null;
  }, [stageData]);

  // User queue position in the performance lineup
  const userQueueInfo = useMemo(() => {
    if (!user?.email || !stageData?.lineup) return null;
    const uEmail = user.email.toLowerCase().trim();
    const lineup: any[] = stageData.lineup || [];
    const myIndex = lineup.findIndex(
      (p: any) => (p.user_email || "").toLowerCase().trim() === uEmail
    );
    if (myIndex === -1) return null;

    const myEntry = lineup[myIndex];
    const myOrder = myEntry.order || myIndex + 1;
    const isPresent = Boolean(myEntry.is_present || myEntry.attendance_status === "PRESENT");

    // When results are published / competition is over, no one is on stage anymore —
    // the lineup's stage_status can be stale, so force a concluded view.
    const concluded = Boolean(comp.results_published || comp.result_status === "PUBLISHED" || comp.judging_status === "CLOSED");
    const currentPerformer = concluded ? null : stageData.current_performer;
    const currentEmail = (currentPerformer?.user_email || "").toLowerCase().trim();
    const isCurrent = Boolean(currentEmail && currentEmail === uEmail);

    let currIdx = -1;
    if (currentEmail) {
      currIdx = lineup.findIndex((p: any) => (p.user_email || "").toLowerCase().trim() === currentEmail);
    }
    const isCompleted = concluded || myEntry.stage_status === "COMPLETED" || (!isCurrent && myEntry.stage_status === "ON_STAGE");
    const aheadCount = currIdx >= 0 ? Math.max(0, myIndex - currIdx) : myIndex;
    const isNextUp = !isCurrent && !isCompleted && aheadCount === 1;

    const presentCount = Number(stageData.present_count ?? lineup.filter((p: any) => p.is_present).length);
    const totalParticipants = Number(stageData.total_participants ?? lineup.length);
    const waitingCount = Math.max(0, totalParticipants - presentCount);

    return {
      entry: myEntry,
      order: myOrder,
      isPresent,
      isCurrent,
      isNextUp,
      isCompleted,
      aheadCount,
      totalParticipants,
      presentCount,
      waitingCount,
    };
  }, [user?.email, stageData, comp]);

  const effectiveComp = useMemo(() => {
    const cr = roundsData?.current_round ?? (comp as any)?.current_round ?? 1;
    const r1Done = Boolean(cr > 1 || roundsData?.rounds?.some((r: any) => r.round_number === 1 && r.status === "COMPLETED"));
    return {
      ...comp,
      current_round: cr,
      round_1_completed: r1Done,
    };
  }, [comp, roundsData]);

  const lifecycle = getCompetitionLifecycle(effectiveComp);
  const open = lifecycle.canRegister;
  const isResultsPublished = lifecycle.isResultsOut;
  const isArtComp = isArtImageCompetition(comp);
  const isVoteOnly = isVoteOnlyCompetition(comp);
  const isArtGalleryPublished = Boolean(
    comp.submissions_published ||
      comp.gallery_published ||
      comp.public_voting_gallery_enabled
  );
  // Once the competition has concluded (results out / ended / judging closed), the
  // live-stage feed can still carry stale stage_status="ON_STAGE" rows from the
  // backend. Treat the stage as closed so no one is shown "On Stage" after the end.
  const stageConcluded =
    isResultsPublished || lifecycle.isEnded || comp.judging_status === "CLOSED";
  const backendVotingStatus = String(comp.voting_status || "").toUpperCase();
  const votingWindowAllows =
    typeof comp.can_vote === "boolean"
      ? comp.can_vote
      : backendVotingStatus !== "CLOSED" && backendVotingStatus !== "ENDED" && backendVotingStatus !== "UPCOMING";
  const isVotingOpen = Boolean(
    comp.audience_voting_enabled !== false &&
    votingWindowAllows &&
    !isResultsPublished &&
    (isArtComp ? isArtGalleryPublished : !lifecycle.isEnded)
  );
  // Follow backend submission availability strictly (matching the mobile app):
  // confirmed registrants can upload entries immediately while results are unpublished,
  // unless the backend explicitly sets `upload_after_end: true` or `can_submit: false`.
  const awaitingArtEndForUpload = Boolean(
    (((comp as any).upload_after_end === true && !lifecycle.isEnded && !isResultsPublished) ||
      (comp as any).can_submit === false) &&
      !isEditingSubmission
  );

  const isParticipant = Boolean(
    Boolean(userQueueInfo) ||
    enrollmentInfo?.reference ||
    enrollmentInfo?.submission_id ||
    step === "submit" ||
    step === "done" ||
    (user?.email &&
      rows.some(
        (r) =>
          r.email?.toLowerCase() === user.email.toLowerCase() ||
          r.participant_id?.toLowerCase() === user.email.toLowerCase()
      ))
  );

  // Authoritative live leaderboard loader with per-round cache & monotonic request guard (zero blink on round switch)
  const loadLeaderboard = useCallback(async (targetRound?: number, opts?: { showLoading?: boolean }) => {
    if (!id) return;
    const rid = ++lbReqIdRef.current;
    try {
      let rData = roundsDataRef.current;
      if (!rData || targetRound === undefined) {
        try {
          const freshRounds = await publicApi.rounds(id);
          if (freshRounds && Array.isArray(freshRounds.rounds) && freshRounds.rounds.length > 0) {
            rData = freshRounds;
            roundsDataRef.current = freshRounds;
            if (rid === lbReqIdRef.current) setRoundsData(freshRounds);
          }
        } catch {
          // Ignored
        }
      }

      const activeR = Number(targetRound ?? (rData?.current_round ?? (comp as any)?.current_round ?? 1)) || 1;
      if (rid !== lbReqIdRef.current) return;

      const cached = lbCacheRef.current.get(activeR);
      if (cached) {
        setIsScorePublic(cached.isScorePublic);
        setCategoryLeaderboards(cached.categoryLeaderboards);
        setRows(cached.rows);
        setLbLoading(false);
      } else if (opts?.showLoading) {
        setRows([]);
        setCategoryLeaderboards({});
        setLbLoading(true);
      }
      setLeaderboardRound(activeR);

      let data: any = null;
      if (rData && Array.isArray(rData.rounds) && rData.rounds.length > 1) {
        data = await publicApi.roundLeaderboard(id, activeR);
      } else {
        data = await publicApi.leaderboard(id);
      }
      if (rid !== lbReqIdRef.current) return;

      const pub = data?.score_visible_for_public !== undefined
        ? Boolean(data.score_visible_for_public)
        : (data?.is_published !== undefined ? Boolean(data.is_published) : Boolean((comp as any)?.score_visible_for_public ?? comp?.results_published ?? false));
      const nextCatLbs =
        pub && data?.category_leaderboards && typeof data.category_leaderboards === "object"
          ? data.category_leaderboards
          : {};
      const nextRows: Row[] =
        pub && Array.isArray(data?.leaderboard)
          ? data.leaderboard.map((r: any) => ({
              ...r,
              audience_votes: r.audience_votes ?? r.raw_audience_votes ?? 0,
              final_score: r.final_score,
              points: r.points ?? r.final_score,
              is_verified: Boolean(r.is_verified || r.verified_badge || r.verified_tick),
              verified_badge: Boolean(r.is_verified || r.verified_badge || r.verified_tick),
            }))
          : [];

      lbCacheRef.current.set(activeR, {
        rows: nextRows,
        categoryLeaderboards: nextCatLbs,
        isScorePublic: pub,
      });
      setIsScorePublic(pub);
      setCategoryLeaderboards(nextCatLbs);
      setRows(nextRows);
    } catch (e) {
      console.warn("Could not fetch live leaderboard:", e);
    } finally {
      if (rid === lbReqIdRef.current) setLbLoading(false);
    }
  }, [id, comp]);

  const handleRoundChange = useCallback(
    (roundNum: number) => {
      if (!roundNum || roundNum === leaderboardRound) return;
      setLeaderboardRound(roundNum);
      setLeaderboardCategory("ALL");
      const cached = lbCacheRef.current.get(roundNum);
      if (cached) {
        setIsScorePublic(cached.isScorePublic);
        setCategoryLeaderboards(cached.categoryLeaderboards);
        setRows(cached.rows);
        setLbLoading(false);
      } else {
        setRows([]);
        setCategoryLeaderboards({});
        setLbLoading(true);
      }
      loadLeaderboard(roundNum, { showLoading: !cached });
    },
    [leaderboardRound, loadLeaderboard]
  );

  const hasVisualGallery = Boolean(
    (comp as any)?.submissions_published ||
      (comp as any)?.gallery_published ||
      (comp as any)?.public_voting_gallery_enabled ||
      (comp as any)?.allow_image_upload ||
      (comp as any)?.allow_video_upload ||
      (Array.isArray((comp as any)?.submission_formats) &&
        (comp as any).submission_formats.some((x: string) => x === "IMAGE" || x === "VIDEO_UPLOAD")) ||
      (Array.isArray((comp as any)?.dynamic_submission_fields) &&
        (comp as any).dynamic_submission_fields.some(
          (f: any) => String(f?.type || "").toUpperCase() === "IMAGE"
        ))
  );

  const leaderboardCategories = useMemo(() => {
    const set = new Set<string>();
    if (categoryLeaderboards && typeof categoryLeaderboards === "object") {
      Object.keys(categoryLeaderboards).forEach((k) => k && set.add(k.trim()));
    }
    rows.forEach((r) => {
      if (r.category && typeof r.category === "string" && r.category.trim()) {
        set.add(r.category.trim());
      }
    });
    const compCats = (comp as any)?.categories;
    if (Array.isArray(compCats)) {
      compCats.forEach((c: any) => {
        const name = typeof c === "string" ? c : c?.name;
        if (name && typeof name === "string" && name.trim()) set.add(name.trim());
      });
    }
    return Array.from(set);
  }, [categoryLeaderboards, rows, comp]);

  const displayedRows = useMemo(() => {
    let list = rows;
    if (leaderboardCategory !== "ALL") {
      const cClean = leaderboardCategory.trim().toLowerCase();
      const precalcKey = Object.keys(categoryLeaderboards).find((k) => k.trim().toLowerCase() === cClean);
      if (precalcKey && Array.isArray(categoryLeaderboards[precalcKey]) && categoryLeaderboards[precalcKey].length > 0) {
        list = categoryLeaderboards[precalcKey].map((r: any) => ({
          ...r,
          audience_votes: r.audience_votes ?? r.raw_audience_votes ?? 0,
          final_score: r.final_score,
          points: r.points ?? r.final_score,
          is_verified: Boolean(r.is_verified || r.verified_badge || r.verified_tick),
          verified_badge: Boolean(r.is_verified || r.verified_badge || r.verified_tick),
        }));
      } else {
        list = rows.filter((r) => (r.category || "General").trim().toLowerCase() === cClean);
      }
    }

    // Sort descending: by final_score / points, then judge score, then votes
    const sorted = [...list].sort((a: any, b: any) => {
      const aPts = Number(a.final_score ?? a.points ?? a.judge_score ?? a.audience_votes ?? 0);
      const bPts = Number(b.final_score ?? b.points ?? b.judge_score ?? b.audience_votes ?? 0);
      if (bPts !== aPts) return bPts - aPts;
      return Number(b.audience_votes ?? 0) - Number(a.audience_votes ?? 0);
    });

    return sorted.map((r, idx) => ({
      ...r,
      category_rank: idx + 1,
      rank: leaderboardCategory !== "ALL" ? idx + 1 : (r.rank ?? (idx + 1)),
    }));
  }, [rows, leaderboardCategory, categoryLeaderboards]);

  const selfLeaderboardRow = useMemo(() => {
    if (!user?.email) return null;
    const uEm = user.email.toLowerCase().trim();
    return (
      displayedRows.find(
        (r: any) =>
          (r.email || r.participant_id || r.user_email || "").toLowerCase().trim() === uEm
      ) ||
      rows.find(
        (r: any) =>
          (r.email || r.participant_id || r.user_email || "").toLowerCase().trim() === uEm
      ) ||
      null
    );
  }, [user?.email, displayedRows, rows]);

  // Fetch live leaderboard on mount & when competition changes
  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  // Authoritative enrollment check directly for this competition ID
  useEffect(() => {
    if (!user || !id) return;
    setCheckingEnrollment(true);

    // 1. Authoritative check via /my-registration endpoint
    competeApi
      .myRegistration(id)
      .then((reg) => {
        if (reg?.is_registered) {
          if (reg.is_confirmed) {
            const isCash = reg.payment_method === "CASH" || Boolean(reg.cash_payment);
            setEnrollmentInfo({
              reference: reg.registration_reference,
              registered_at: reg.registered_at,
              submission_id: reg.submission_id,
              submission_files: reg.submission_files,
              submission_url: reg.submission_url,
              audio_url: reg.audio_url,
              video_url: reg.video_url,
              title: reg.title,
              description: reg.description,
              submitted_at: reg.updated_at || reg.submitted_at || reg.registered_at,
              updated_at: reg.updated_at,
              payment_method: reg.payment_method,
              cash_payment: isCash,
              cash_status: reg.cash_status,
              category: (reg as any).category,
              current_round: (reg as any).current_round,
              current_round_name: (reg as any).current_round_name,
              total_rounds: (reg as any).total_rounds,
              qualified_rounds: (reg as any).qualified_rounds,
              round_status: (reg as any).round_status,
              is_qualified_for_current_round: (reg as any).is_qualified_for_current_round,
              can_submit: (reg as any).can_submit,
            });
            if ((reg as any).category) {
              setSelectedCategory((reg as any).category);
            }
            const curR = Number((reg as any).current_round ?? 1);
            const qualForRound = (reg as any).is_qualified_for_current_round !== false;
            if (curR > 1 && !qualForRound) {
              setStep("done");
              setMsg({
                tone: "err",
                text: `Round ${curR} is now active. Only contestants qualified from the previous round can submit entries for Round ${curR}.`,
              });
            } else if (reg.has_submitted) {
              setStep("done");
              setMsg({
                tone: "ok",
                text: curR > 1
                  ? `You have submitted your Round ${curR} entry!`
                  : "You have submitted your entry for this competition!",
              });
            } else {
              setStep(fields.length ? "submit" : "done");
              setMsg({
                tone: "ok",
                text: curR > 1
                  ? `Congratulations! You qualified for Round ${curR}. Please upload your new Round ${curR} entry below.`
                  : isCash
                  ? `You are enrolled via Cash on Spot (${reg.registration_reference || "Confirmed"}). Remember to deposit entry fee at the venue counter on event day. Upload your entry below.`
                  : `You are enrolled in this competition! (${reg.registration_reference || "Confirmed"}) Upload your entry below.`,
              });
            }
            loadLeaderboard();
            return;
          } else {
            // Unconfirmed / Pending Payment — Keep registration step active so user can complete payment
            setStep("register");
            setMsg({
              tone: "err",
              text: "You have a pending registration. Please complete entry fee payment below to confirm your registration and submit your entry.",
            });
            return;
          }
        } else {
          // Explicitly NOT registered: Keep registration step clean
          setStep("register");
        }
        // Fallback: Check dashboard if not found in modern registrations
        return profileApi.dashboard().then((d) => {
          const myComps = Array.isArray(d?.my_competitions) ? d.my_competitions : [];
          const match = myComps.find(
            (c: any) =>
              String(c.competition_id || c._id || c.activity_id) === String(id) ||
              String(c.title || c.name || "").toLowerCase().trim() ===
                String(comp.title || comp.name || "").toLowerCase().trim()
          );
          if (match) {
            const isConfirmed =
              match.status === "CONFIRMED" ||
              match.payment_status === "PAID" ||
              match.payment_status === "NOT_REQUIRED" ||
              match.is_confirmed === true;

            if (isConfirmed) {
              const isCash = match.payment_method === "CASH" || Boolean(match.cash_payment);
              setEnrollmentInfo({
                reference: match.registration_reference,
                registered_at: match.registered_at,
                submission_id: match.submission_id,
                submission_files: match.submission_files,
                submission_url: match.submission_url,
                audio_url: match.audio_url,
                submitted_at: match.updated_at || match.submitted_at,
                updated_at: match.updated_at,
                rank: match.rank,
                score: match.score,
                payment_method: match.payment_method,
                cash_payment: isCash,
                cash_status: match.cash_status,
              });
              if (match.has_submitted) {
                setStep("done");
                setMsg({ tone: "ok", text: "You have submitted your entry for this competition!" });
              } else {
                setStep(fields.length ? "submit" : "done");
                setMsg({
                  tone: "ok",
                  text: isCash
                    ? `You are enrolled via Cash on Spot (${match.registration_reference || "Confirmed"}). Remember to deposit entry fee at the venue counter on event day. Upload your entry below.`
                    : `You are enrolled in this competition! (${match.registration_reference || "Confirmed"}) Upload your entry below.`,
                });
              }
            } else {
              setStep("register");
              setMsg({
                tone: "err",
                text: "You have a pending registration. Please complete entry fee payment below to confirm your registration and submit your entry.",
              });
            }
          }
        });
      })
      .catch(() => {
        // Fallback to strict ID-based check only from profile dashboard
        profileApi
          .dashboard()
          .then((d) => {
            const myComps = Array.isArray(d?.my_competitions) ? d.my_competitions : [];
            const match = myComps.find(
              (c: any) =>
                String(c.competition_id || c.activity_id || "") === String(id)
            );
            if (match) {
              const isConfirmed =
                match.status === "CONFIRMED" ||
                match.payment_status === "PAID" ||
                match.payment_status === "NOT_REQUIRED" ||
                match.is_confirmed === true;

              if (isConfirmed) {
                const isCash = match.payment_method === "CASH" || Boolean(match.cash_payment);
                setEnrollmentInfo({
                  reference: match.registration_reference,
                  registered_at: match.registered_at,
                  submission_id: match.submission_id,
                  submission_files: match.submission_files,
                  submission_url: match.submission_url,
                  audio_url: match.audio_url,
                  submitted_at: match.updated_at || match.submitted_at,
                  updated_at: match.updated_at,
                  payment_method: match.payment_method,
                  cash_payment: isCash,
                  cash_status: match.cash_status,
                });
                if (match.has_submitted) {
                  setStep("done");
                  setMsg({ tone: "ok", text: "You have submitted your entry for this competition!" });
                } else {
                  setStep(fields.length ? "submit" : "done");
                  setMsg({
                    tone: "ok",
                    text: isCash
                      ? `You are enrolled via Cash on Spot (${match.registration_reference || "Confirmed"}). Remember to deposit entry fee at the venue counter on event day. Upload your entry below.`
                      : `You are enrolled in this competition! (${match.registration_reference || "Confirmed"}) Upload your entry below.`,
                  });
                }
              } else {
                setStep("register");
                setMsg({
                  tone: "err",
                  text: "You have a pending registration. Please complete entry fee payment below to confirm your registration and submit your entry.",
                });
              }
            } else {
              setStep("register");
            }
          })
          .catch(() => {});
      })
      .finally(() => setCheckingEnrollment(false));
    // Check certificate
    certificatesApi
      .myCertificates({ activity_id: id })
      .then((res) => {
        const certList = res?.certificates || (Array.isArray(res) ? res : []);
        if (certList.length > 0) setUserCert(certList[0]);
      })
      .catch(() => {});
  }, [user, id, comp.title, comp.name, fields.length]);

  useEffect(() => {
    if (
      step === "done" &&
      !isResultsPublished &&
      fields.length > 0 &&
      typeof window !== "undefined" &&
      window.location.hash === "#edit-submission"
    ) {
      setFiles({});
      setIsEditingSubmission(true);
      setStep("submit");
      setMsg(null);
      setTimeout(() => {
        document.getElementById("register-action")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    }
  }, [step, isResultsPublished, fields.length]);

  // Smooth scroll to voting / contestants section if hash is present
  useEffect(() => {
    if (typeof window === "undefined") return;
    const hash = window.location.hash;
    if (hash === "#voting" || hash === "#contestants-section") {
      setTimeout(() => {
        const target =
          document.getElementById("voting") || document.getElementById("contestants-section");
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 350);
    }
  }, []);

  // Keep refs to active round and loader so WebSocket updates always refresh the selected round & categories
  const leaderboardRoundRef = useRef(leaderboardRound);
  const loadLeaderboardRef = useRef(loadLeaderboard);
  const isMultiRoundRef = useRef(false);
  useEffect(() => {
    leaderboardRoundRef.current = leaderboardRound;
  }, [leaderboardRound]);
  useEffect(() => {
    loadLeaderboardRef.current = loadLeaderboard;
  }, [loadLeaderboard]);
  useEffect(() => {
    isMultiRoundRef.current = Boolean(roundsData?.rounds && roundsData.rounds.length > 1);
  }, [roundsData?.rounds]);

  // Real-time WebSocket Leaderboard Updates
  useEffect(() => {
    if (!id || typeof window === "undefined") return;
    let ws: WebSocket | null = null;
    let timer: NodeJS.Timeout | null = null;

    try {
      const wsUrl = competeApi.socketUrl(id);
      ws = new WebSocket(wsUrl);

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          const evtType = String(payload.type || payload.event || "").toUpperCase();
          if (evtType === "SCORES_VISIBILITY_CHANGED" || evtType === "RESULTS_PUBLISHED") {
            const nextPub = Boolean(payload.score_visible_for_public ?? payload.results_published ?? false);
            setIsScorePublic(nextPub);
            if (!nextPub) {
              setRows([]);
              setCategoryLeaderboards({});
            }
            loadLeaderboardRef.current(leaderboardRoundRef.current);
          } else if (evtType === "INITIAL_STATE" && Array.isArray(payload.leaderboard)) {
            const initPub = payload.score_visible_for_public !== undefined
              ? Boolean(payload.score_visible_for_public)
              : (payload.is_published !== undefined ? Boolean(payload.is_published) : false);
            setIsScorePublic(initPub);
            if (!initPub) {
              setRows([]);
              setCategoryLeaderboards({});
            } else if (!isMultiRoundRef.current) {
              setRows(
                payload.leaderboard.map((r: any) => ({
                  ...r,
                  audience_votes: r.audience_votes ?? r.raw_audience_votes,
                  final_score: r.final_score,
                }))
              );
            }
          } else if (
            evtType === "LEADERBOARD_UPDATED" ||
            evtType === "SCORE_SUBMITTED" ||
            evtType === "LIVE_SCORE_BROADCAST" ||
            evtType === "SUBMISSIONS_PUBLISHED"
          ) {
            if (payload.score_visible_for_public !== undefined) {
              const nextPub = Boolean(payload.score_visible_for_public);
              setIsScorePublic(nextPub);
              if (!nextPub) {
                setRows([]);
                setCategoryLeaderboards({});
              }
            }
            setGalleryRefreshKey((k) => k + 1);
            loadLeaderboardRef.current(leaderboardRoundRef.current);
          }
        } catch {}
      };
    } catch {}

    return () => {
      if (timer) clearTimeout(timer);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    };
  }, [id]);

  const loadRazorpay = () =>
    new Promise<boolean>((resolve) => {
      if ((window as any).Razorpay) return resolve(true);
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.body.appendChild(s);
    });

  async function doRegister() {
    if (!lifecycle.canRegister) {
      setMsg({ tone: "err", text: lifecycle.regMessage });
      return;
    }

    if (!rulesAccepted) {
      setMsg({ tone: "err", text: "Please check the box below to accept the competition rules and eligibility criteria." });
      return;
    }

    if (!selectedCatEligibility.eligible) {
      setMsg({ tone: "err", text: selectedCatEligibility.reason });
      return;
    }

    setBusy(true);
    setMsg(null);
    try {
      const chosenCat = selectedCategory || availableCategories[0]?.name || "General";
      const dobParam = participantDob.trim() || undefined;

      const el = await competeApi.eligibility(id, chosenCat, dobParam);
      if (!el.eligible) {
        setMsg({ tone: "err", text: el.reason || "You are not eligible for this category division." });
        setBusy(false);
        return;
      }

      const fee = activeCategoryFee;
      const chosenMode = fee > 0 ? paymentMode : "ONLINE";

      const regRes = await competeApi.register(id, true, chosenMode, chosenCat, dobParam);

      // If Cash on Spot, free registration, or confirmed without payment gateway
      if (
        chosenMode === "CASH" ||
        regRes.payment_method === "CASH" ||
        regRes.status === "CONFIRMED" ||
        !regRes.payment_info
      ) {
        const isCash = chosenMode === "CASH" || regRes.payment_method === "CASH";
        setEnrollmentInfo((s) => ({
          ...s,
          reference: regRes.reference,
          payment_method: regRes.payment_method || chosenMode,
          cash_payment: isCash,
          category: regRes.category || chosenCat,
        }));
        setStep(fields.length ? "submit" : "done");
        revealRegisterPanel();
        loadLeaderboard();
        if (isCash) {
          setMsg({
            tone: "ok",
            text: `Registration confirmed for ${chosenCat} with Cash on Spot! Please deposit ₹${fee} cash at the venue registration counter on event day.`,
          });
        } else {
          setMsg({ tone: "ok", text: `You're registered in ${chosenCat} division!` });
        }
        return;
      }

      // Paid registration — open Razorpay checkout
      const pInfo = regRes.payment_info;
      const checkout = pInfo.checkout_data || {};
      const keyId = checkout.key || pInfo.key_id || sanitizePublicEnv(process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID);

      if (!keyId) {
        setMsg({ tone: "err", text: "Payment gateway is being configured. Please try again shortly." });
        return;
      }

      const rzpLoaded = await loadRazorpay();
      if (!rzpLoaded) {
        setMsg({ tone: "err", text: "Could not reach Razorpay payment gateway. Check your connection." });
        return;
      }

      const feeAmount = (checkout.amount ? checkout.amount / 100 : 0) || activeCategoryFee;

      const validOrderId = getValidRazorpayOrderId(checkout.order_id || pInfo.order_id);
      const normalizedContact = formatRazorpayContact(user?.phone_number);

      const rzp = new (window as any).Razorpay({
        key: keyId,
        amount: checkout.amount || Math.round(feeAmount * 100),
        currency: checkout.currency || "INR",
        name: "Upgrade Talents India",
        description: `Entry Fee — ${comp.title || comp.name || "Competition"}`,
        ...(validOrderId ? { order_id: validOrderId } : {}),
        prefill: {
          email: user?.email || "",
          name: user?.name || "",
          ...(normalizedContact ? { contact: normalizedContact } : {}),
        },
        config: getRazorpayDisplayConfig(),
        theme: { color: "#bfff2e" },
        modal: {
          ondismiss: () => {
            setBusy(false);
            setStep("register");
            setMsg({ tone: "err", text: "Payment was cancelled. Pay entry fee to confirm registration and submit your entry." });
          },
        },
        handler: async (resp: any) => {
          try {
            setBusy(true);
            setMsg({ tone: "ok", text: "Verifying payment…" });
            await competeApi.verifyPayment(id, {
              registration_reference: regRes.reference,
              razorpay_order_id: resp.razorpay_order_id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            });
            setEnrollmentInfo((s) => ({
              ...s,
              reference: regRes.reference,
              payment_method: "ONLINE",
              category: regRes.category || chosenCat,
            }));
            setStep(fields.length ? "submit" : "done");
            revealRegisterPanel();
            setMsg({ tone: "ok", text: "Payment verified! You are registered. Please upload your entry below." });
            loadLeaderboard();
          } catch (e: any) {
            setMsg({ tone: "err", text: e?.message || "Payment verification failed. Please contact support." });
          } finally {
            setBusy(false);
          }
        },
      });

      rzp.on("payment.failed", (r: any) => {
        setMsg({ tone: "err", text: r?.error?.description || "Payment failed. Please try again." });
        setBusy(false);
      });

      rzp.open();
    } catch (e: any) {
      const m = String(e?.message || "");
      if (/already registered and confirmed/i.test(m)) {
        setStep(fields.length ? "submit" : "done");
        revealRegisterPanel();
        setMsg({ tone: "ok", text: "You're already registered. Upload your entry below." });
        loadLeaderboard();
      } else {
        setStep("register");
        setMsg({ tone: "err", text: m || "Could not register." });
      }
    } finally {
      setBusy(false);
    }
  }

  async function doSubmit() {
    const missing: string[] = [];
    const payloadFiles: File[] = [];
    const fieldNames: string[] = [];

    const YT_REGEX = /^(https?:\/\/)?(www\.|m\.|music\.)?(youtube\.com\/(watch\?v=|embed\/|shorts\/|v\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/i;
    const DRIVE_REGEX = /^(https?:\/\/)?(drive\.google\.com|docs\.google\.com)/i;

    for (const f of fields) {
      const kind = classifySubmissionField(f, comp);
      const mode =
        entryModes[f.name] ||
        (kind === "audio" || kind === "document" || kind === "image" || kind === "video_upload" || kind === "video_hybrid"
          ? "file"
          : "link");
      const file = files[f.name];
      const link = (links[f.name] || "").trim();
      const fieldIdName = f.name;
      const labelName = f.label || f.name;

      const existingUploadedVal = enrollmentInfo?.submission_files?.[f.name];
      const alreadyUploadedHere = isEditingSubmission && typeof existingUploadedVal === "string" && existingUploadedVal.trim().length > 0;
      const usesLinkInput = kind === "link" || ((kind === "dual_av" || kind === "video_hybrid") && mode === "link");

      if (usesLinkInput) {
        if (!link) {
          if (f.required !== false && !alreadyUploadedHere) missing.push(labelName);
        } else {
          if (!/^https?:\/\//i.test(link)) {
            setMsg({ tone: "err", text: `Please enter a valid link starting with http:// or https:// for ${labelName}` });
            return;
          }
          if (String(f.type || "").toUpperCase() === "VIDEO" && kind === "link") {
            if (!YT_REGEX.test(link) && !DRIVE_REGEX.test(link)) {
              setMsg({ tone: "err", text: `For video entries in ${labelName}, please provide a valid YouTube link (e.g. https://youtu.be/... or https://youtube.com/watch?v=...) or Google Drive link.` });
              return;
            }
          }
          const safeName = fieldIdName.replace(/[^a-zA-Z0-9_-]/g, "_");
          const linkFile = new File([link], `${safeName}_link.txt`, { type: "text/plain" });
          payloadFiles.push(linkFile);
          fieldNames.push(fieldIdName);
        }
      } else {
        if (!file) {
          if (f.required !== false && !alreadyUploadedHere) missing.push(labelName);
        } else {
          const lowerName = file.name.toLowerCase();
          const mimeLower = (file.type || "").split(";")[0].trim().toLowerCase();

          if (kind === "image") {
            if (lowerName.endsWith(".svgz")) {
              setMsg({ tone: "err", text: `Compressed SVGZ files are blocked for security reasons on ${labelName}. Please upload SVG, PNG, JPG, WEBP, HEIC, PSD, PDF, or another supported art format.` });
              return;
            }
            const isImg =
              mimeLower.startsWith("image/") ||
              mimeLower === "application/pdf" ||
              mimeLower === "application/postscript" ||
              mimeLower === "application/illustrator" ||
              mimeLower === "application/photoshop" ||
              mimeLower === "application/x-photoshop" ||
              IMAGE_UPLOAD_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
            if (!isImg) {
              setMsg({ tone: "err", text: `Please select a valid artwork/image file for ${labelName} (JPG, PNG, WEBP, AVIF, GIF, HEIC, HEIF, DNG, RAW, SVG, AI, EPS, PDF, FIG, PSD, PSB, XCF, KRA, AFPHOTO, AFDESIGN, TIFF, BMP, ICO, ICNS, TGA, EXR, HDR, JXL, WBMP).` });
              return;
            }
          } else if (kind === "video_upload" || (kind === "video_hybrid" && mode === "file")) {
            const isVid = mimeLower.startsWith("video/") || DIRECT_VIDEO_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
            if (!isVid) {
              setMsg({ tone: "err", text: `Please choose a video file (MP4, MOV, AVI, MKV, WEBM, M4V, WMV, FLV, RMVB, MXF) for ${labelName}.` });
              return;
            }
            if (file.size > 95 * 1024 * 1024) {
              setMsg({ tone: "err", text: `Video file for ${labelName} exceeds the 95 MB upload limit. Please compress below 95 MB or share a YouTube link.` });
              return;
            }
          } else if (kind === "audio" || (kind === "dual_av" && mode === "file")) {
            const isAllowedAudioExt = ALLOWED_AUDIO_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
            const isConvertibleVideoExt = CONVERTIBLE_VIDEO_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
            const isAllowedAudioMime =
              mimeLower.startsWith("audio/") ||
              mimeLower.startsWith("video/") ||
              mimeLower === "application/ogg";
            if (!(isAllowedAudioExt || isConvertibleVideoExt || isAllowedAudioMime)) {
              setMsg({ tone: "err", text: `Please choose an audio or video file (MP3, WAV, M4A, OGG, OPUS, MPEG, MP4, MOV, etc.) for ${labelName}. It will automatically convert to music.` });
              return;
            }
          } else {
            // Document / general file field (videos strictly allowed only if video upload is explicitly enabled for Dance/video contests)
            const isVid = DIRECT_VIDEO_EXTENSIONS.some((ext) => lowerName.endsWith(ext)) || (mimeLower.startsWith("video/") && mimeLower !== "video/ogg");
            const canUploadVideoOnDoc = Boolean(comp.allow_video_upload || comp.submission_formats?.includes("VIDEO_UPLOAD"));
            if (isVid && !canUploadVideoOnDoc) {
              setMsg({ tone: "err", text: `Video file uploads are not allowed for this competition. ${comp.allow_image_upload ? "Please upload your artwork/image file." : "Please upload an image/document or provide a YouTube link."}` });
              return;
            }
          }
          payloadFiles.push(file);
          fieldNames.push(fieldIdName);
        }
      }
    }

    if (missing.length) {
      setMsg({ tone: "err", text: `Please provide all required entries: ${missing.join(", ")}` });
      return;
    }

    if (payloadFiles.length === 0) {
      setMsg({
        tone: "err",
        text: isEditingSubmission
          ? "Please select a new file or link to replace your existing entry."
          : "Please provide at least one entry file or link to submit.",
      });
      return;
    }

    setBusy(true);
    setMsg(null);
    try {
      const activeRoundToSubmit = Number(enrollmentInfo?.current_round ?? roundsData?.current_round ?? 1);
      const subRes = await competeApi.submit(id, payloadFiles, fieldNames, {
        title: submissionTitle,
        description: submissionDescription,
        round_number: activeRoundToSubmit,
      });
      setEnrollmentInfo((s) => ({
        ...s,
        submission_id: subRes?.submission_id || s?.submission_id,
        submission_files: subRes?.files || s?.submission_files,
        submission_url: subRes?.submission_url ?? s?.submission_url,
        audio_url: subRes?.audio_url ?? s?.audio_url,
        video_url: subRes?.video_url ?? s?.video_url,
        title: subRes?.title ?? (submissionTitle || s?.title),
        description: subRes?.description ?? (submissionDescription || s?.description),
        submitted_at: subRes?.updated_at || new Date().toISOString(),
        updated_at: subRes?.updated_at || new Date().toISOString(),
      }));
      setFiles({});
      const wasEdit = isEditingSubmission;
      setIsEditingSubmission(false);
      setStep("done");
      setGalleryRefreshKey((k) => k + 1);
      revealRegisterPanel();
      setMsg({
        tone: "ok",
        text: wasEdit
          ? "Entry updated successfully! Admin and Judges now see your updated submission."
          : "Entry submitted successfully! It is now queued for review.",
      });
    } catch (e: any) {
      setMsg({ tone: "err", text: e?.message || "Submission failed. Please check your files and try again." });
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!id || !user?.email) {
      setVoted(new Set());
      setPaidVoted(new Set());
      return;
    }
    let alive = true;
    competeApi
      .myVotes(id)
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
      })
      .catch(() => {
        // Keep current client state if backend endpoint unavailable momentarily
      });
    return () => {
      alive = false;
    };
  }, [id, user?.email, galleryRefreshKey]);

  async function doVote(
    pid?: string,
    roundNumber?: number
  ): Promise<{ ok: boolean; action?: "voted" | "unvoted"; audience_votes?: number }> {
    if (!pid || !user || !isVotingOpen) return { ok: false };

    const pidLow = pid.toLowerCase();
    const isPaidHere = paidVoted.has(pid) || paidVoted.has(pidLow);
    const alreadyVoted = voted.has(pid) || voted.has(pidLow);
    if (alreadyVoted && isPaidHere) {
      setMsg({ tone: "err", text: "Paid vote packs cannot be unvoted." });
      return { ok: false };
    }

    const isSelfVote =
      Boolean(user.email) &&
      (pidLow === user.email.toLowerCase() ||
        enrollmentInfo?.submission_id === pid ||
        rows.some(
          (r: any) =>
            (r.participant_id === pid || r.email === pid || r.submission_id === pid) &&
            (r.email?.toLowerCase() === user.email.toLowerCase() ||
              r.participant_id?.toLowerCase() === user.email.toLowerCase())
        ));

    if (isSelfVote) {
      setMsg({
        tone: "err",
        text: "Contestants cannot vote for their own submission.",
      });
      return { ok: false };
    }

    setVotingId(pid);
    try {
      const targetRoundNum = roundNumber ?? (Number(roundsData?.current_round ?? enrollmentInfo?.current_round ?? 1) || undefined);
      const res = await competeApi.vote(id, pid, "WEBSITE", {
        toggle: true,
        round_number: targetRoundNum,
      });
      const action: "voted" | "unvoted" =
        res?.action === "unvoted" || res?.voted === false ? "unvoted" : "voted";
      const canonicalPid = res?.participant_id ? String(res.participant_id) : "";
      const subId = res?.submission_id ? String(res.submission_id) : "";
      const updatedVotes =
        typeof res?.audience_votes === "number" ? res.audience_votes : undefined;

      setVoted((prev) => {
        const next = new Set(prev);
        const keys = [pid, pidLow, canonicalPid, canonicalPid.toLowerCase(), subId, subId.toLowerCase()].filter(Boolean);
        if (action === "unvoted") {
          keys.forEach((k) => next.delete(k));
        } else {
          keys.forEach((k) => next.add(k));
        }
        return next;
      });
      setRows((rs: any[]) =>
        rs.map((r) => {
          const matches =
            r.participant_id === pid ||
            r.submission_id === pid ||
            (canonicalPid && r.participant_id === canonicalPid) ||
            (subId && r.submission_id === subId);
          if (!matches) return r;
          return {
            ...r,
            audience_votes:
              updatedVotes !== undefined
                ? updatedVotes
                : Math.max(0, (r.audience_votes || 0) + (action === "voted" ? 1 : -1)),
          };
        })
      );
      setGalleryRefreshKey((k) => k + 1);
      setMsg({
        tone: "ok",
        text:
          action === "unvoted"
            ? "Vote removed successfully."
            : "Vote cast successfully! Your vote has been recorded.",
      });
      return { ok: true, action, audience_votes: updatedVotes };
    } catch (e: any) {
      setMsg({
        tone: "err",
        text: e?.message || "Failed to update vote. Audience voting is restricted to non-contestants.",
      });
      return { ok: false };
    } finally {
      setVotingId(null);
    }
  }

  async function handleDownloadCert() {
    if (!userCert) return;
    const certId = userCert.certificate_id || userCert.id || userCert._id;
    setDownloadingCert(true);
    try {
      const blob = await certificatesApi.downloadPdf(certId);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Certificate_${(comp.title || "Competition").replace(/\s+/g, "_")}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      alert("Could not download certificate PDF. Please check your dashboard.");
    } finally {
      setDownloadingCert(false);
    }
  }

  function renderRules() {
    const r = comp.rules;
    if (!r) return null;
    if (typeof r === "string") {
      return (
        <Reveal className="mt-8">
          <SectionLabel>Rules & Guidelines</SectionLabel>
          <div className="mt-4">
            <FormattedDescription content={r} />
          </div>
        </Reveal>
      );
    }

    const sections = [
      { label: "Eligibility Requirements", content: r.eligibility_requirements },
      { label: "Submission Guidelines", content: r.submission_guidelines },
      { label: "Disqualification Rules", content: r.disqualification_rules },
      { label: "Prize Information", content: r.prize_information },
      { label: "Terms & Conditions", content: r.terms_and_conditions },
    ].filter((s) => Boolean(s.content?.trim()));

    if (!sections.length) return null;

    return (
      <Reveal className="mt-8">
        <SectionLabel>Rules & Criteria</SectionLabel>
        <div className="mt-3 grid gap-3 max-w-2xl">
          {sections.map((s, idx) => (
            <div key={idx} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <h4 className="font-semibold text-xs text-[var(--fg)] uppercase tracking-wider">{s.label}</h4>
              <p className="mt-1.5 whitespace-pre-line text-[13px] leading-relaxed text-[var(--fg-muted)]">
                {s.content}
              </p>
            </div>
          ))}
        </div>
      </Reveal>
    );
  }

  const prioritizeActionCard = step === "submit" || lifecycle.canRegister;

  return (
    <section className={cn("container-x relative pb-24 pt-6 md:pt-14", step === "done" ? "max-w-5xl mx-auto" : "grid gap-8 lg:gap-10 lg:grid-cols-[1fr_380px]")}>
      {/* ── Left / Main: info (appears below action card on mobile when registration/submission is active) ── */}
      <div className={cn("min-w-0", step !== "done" && prioritizeActionCard ? "order-2 lg:order-1" : "order-1")}>
        {/* Results Published Announcement Banner */}
        {isResultsPublished && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border-2 border-emerald-500/40 bg-emerald-500/10 p-5 shadow-lg"
          >
            <div className="flex items-center gap-3">
              <div className="grid size-11 place-items-center rounded-xl bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                <Trophy className="size-6" />
              </div>
              <div>
                <p className="font-display font-bold text-emerald-700 dark:text-emerald-300 text-base">Official Final Results Published!</p>
                <p className="text-xs text-emerald-700/80 dark:text-emerald-300/80">
                  {isVoteOnly
                    ? "Winners and certified category-wise leaderboard are now available."
                    : "Winners, certified leaderboard and judge reviews are now available."}
                </p>
              </div>
            </div>
            <Link
              href={`/leaderboard?competition=${id}`}
              className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold text-[var(--on-accent)] transition-all shadow-md active:scale-95 shrink-0"
              style={{ background: "var(--grad-brand)" }}
            >
              View Certified Results →
            </Link>
          </motion.div>
        )}

        {/* ── Multi-Round Knockout Stages Pipeline ── */}
        {roundsData && Array.isArray(roundsData.rounds) && roundsData.rounds.length > 1 && (
          <Reveal className="mb-8">
            <div className="rounded-2xl border border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-[var(--surface-2)] to-amber-500/10 p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="grid size-9 place-items-center rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-400">
                    <Layers className="size-4.5" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-sm sm:text-base text-[var(--fg)] flex items-center gap-2">
                      <span>Knockout Stages &amp; Progression</span>
                      <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10.5px] font-black text-amber-700 dark:text-amber-300">
                        Active: Stage {roundsData.current_round ?? 1} of {roundsData.total_rounds ?? roundsData.rounds.length}
                      </span>
                    </h3>
                    <p className="text-[11.5px] text-[var(--fg-muted)]">
                      Multi-round championship: Prelims ➔ Semi-Finals ➔ Grand Finale. Top performers advance each stage.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {roundsData.rounds.map((rd: any) => {
                  const isActive = rd.round_number === (roundsData.current_round ?? 1);
                  const isCompleted = rd.status === "COMPLETED";

                  return (
                    <div
                      key={rd.round_number}
                      className={cn(
                        "rounded-xl p-3.5 border transition-all flex flex-col justify-between gap-2",
                        isActive
                          ? "border-amber-400 bg-amber-500/15 ring-2 ring-amber-400/40 shadow-md"
                          : isCompleted
                          ? "border-[var(--border)] bg-[var(--surface)] opacity-85"
                          : "border-[var(--border)] bg-[var(--surface-2)]/60"
                      )}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-bold text-[var(--fg)]">
                          {rd.name || `Round ${rd.round_number}`}
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[9.5px] font-extrabold uppercase",
                            isActive
                              ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 animate-pulse"
                              : isCompleted
                              ? "bg-slate-500/20 text-slate-700 dark:text-slate-300 border border-slate-500/30"
                              : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20"
                          )}
                        >
                          {isActive ? "Active Stage" : isCompleted ? "Completed" : "Upcoming"}
                        </span>
                      </div>
                      {rd.description && (
                        <p className="line-clamp-2 text-[11px] text-[var(--fg-muted)] leading-relaxed">{rd.description}</p>
                      )}
                      <div className="pt-2 border-t border-[var(--border)]/60 text-[11px] font-bold">
                        {rd.is_final_round ? (
                          <span className="text-yellow-700 dark:text-yellow-400 flex items-center gap-1">
                            👑 Grand Finale Championship
                          </span>
                        ) : rd.advancing_count ? (
                          <span className="text-amber-700 dark:text-amber-400">
                            Top {rd.advancing_count} advance to next stage
                          </span>
                        ) : (
                          <span className="text-sky-600 dark:text-sky-400">Open Auditions</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </Reveal>
        )}

        {/* ── Qualified for Next Stage Celebratory Banner ── */}
        {enrollmentInfo && (enrollmentInfo.current_round ?? 1) > 1 && enrollmentInfo.round_status === "QUALIFIED" && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8 rounded-2xl border-2 border-amber-400/60 bg-gradient-to-r from-amber-500/25 via-yellow-500/15 to-amber-500/25 p-5 shadow-xl flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3.5">
              <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-amber-400 text-slate-950 font-black shadow-lg">
                <Crown className="size-6 text-slate-950" />
              </div>
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/30 border border-amber-400/50 px-2.5 py-0.5 text-[11px] font-black text-amber-800 dark:text-amber-200 uppercase tracking-wider mb-1">
                  <Sparkles className="size-3 text-amber-700 dark:text-amber-300" /> Stage Qualified
                </span>
                <h4 className="font-display font-black text-base sm:text-lg text-[var(--fg)]">
                  Congratulations! You qualified for Round {enrollmentInfo.current_round}: {roundsData?.rounds?.find((r: any) => r.round_number === enrollmentInfo.current_round)?.name || `Stage ${enrollmentInfo.current_round}`}!
                </h4>
                <p className="text-xs text-amber-800/90 dark:text-amber-100/90 mt-0.5">
                  Your performance cleared the qualification cut-off! Check the stage lineup for your next appearance.
                </p>
              </div>
            </div>
          </motion.div>
        )}

        {/* ── Public Live Stage Performer Announcement Banner: TV News Broadcast Style ── */}
        {!stageConcluded && stageData?.has_active_performer && stageData?.current_performer ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="mb-8 relative overflow-hidden rounded-3xl border-2 border-rose-500/70 bg-gradient-to-r from-neutral-950 via-[#2a0a1e] dark:via-rose-950/40 to-neutral-950 p-5 sm:p-6 shadow-[0_0_40px_rgba(244,63,94,0.35)] backdrop-blur-xl"
          >
            {/* Ambient Red Studio Spotlight Glow */}
            <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 rounded-full bg-rose-600/20 blur-3xl pointer-events-none" />
            <div className="absolute bottom-0 left-0 -ml-16 -mb-16 w-64 h-64 rounded-full bg-rose-600/15 blur-3xl pointer-events-none" />

            {/* Top Broadcast Bar: ON AIR & Audio Wave Equalizer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rose-500/30 pb-3 mb-4">
              <div className="flex items-center gap-2 sm:gap-3">
                <div className="flex items-center gap-2 rounded-full bg-rose-600 px-3.5 py-1 text-xs font-black uppercase tracking-widest text-white shadow-[0_0_20px_rgba(225,29,72,0.8)]">
                  <span className="relative flex size-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
                    <span className="relative inline-flex rounded-full size-2 bg-white" />
                  </span>
                  <span>LIVE ON STAGE • BREAKING BROADCAST</span>
                </div>

                {/* Animated Audio Waveform Bars */}
                <div className="flex items-center gap-1 h-4 px-2 py-0.5 rounded-full bg-black/50 border border-white/10" title="Live Stage Audio Feed Active">
                  <span className="w-1 bg-rose-400 rounded-full animate-[pulse_0.8s_ease-in-out_infinite] h-3" />
                  <span className="w-1 bg-rose-400 rounded-full animate-[pulse_1.2s_ease-in-out_infinite] h-4" />
                  <span className="w-1 bg-rose-400 rounded-full animate-[pulse_0.6s_ease-in-out_infinite] h-2" />
                  <span className="w-1 bg-rose-400 rounded-full animate-[pulse_1.0s_ease-in-out_infinite] h-3.5" />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-black/60 border border-rose-500/40 px-2.5 py-1 font-mono text-[11px] font-bold text-rose-300">
                  STAGE ORDER #{stageData.current_performer.stage_order || 1}
                </span>
                <button
                  type="button"
                  onClick={() => setShowLineupModal(true)}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/20 hover:bg-rose-500/30 px-3 py-1 text-xs font-bold text-rose-200 transition-all shadow-md active:scale-95"
                >
                  <Users className="size-3.5" />
                  <span>Lineup ({stageData.total_participants || stageData.lineup?.length || 0})</span>
                </button>
              </div>
            </div>

            {/* Main Stage Performer Spotlight */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="flex items-center gap-4 min-w-0">
                <div className="relative shrink-0">
                  {stageData.current_performer.avatar || stageData.current_performer.user_photo ? (
                    <img
                      src={imageFor(stageData.current_performer.avatar || stageData.current_performer.user_photo, 1)}
                      alt={stageData.current_performer.participant_name}
                      className="size-16 sm:size-20 rounded-2xl object-cover border-2 border-rose-500 shadow-[0_0_25px_rgba(244,63,94,0.5)]"
                    />
                  ) : (
                    <div className="grid size-16 sm:size-20 place-items-center rounded-2xl border-2 border-rose-500 bg-rose-500/20 text-rose-200 font-black text-2xl shadow-[0_0_25px_rgba(244,63,94,0.5)]">
                      {((stageData.current_performer.participant_name || stageData.current_performer.user_name || "P")[0] || "P").toUpperCase()}
                    </div>
                  )}
                  {(stageData.current_performer.is_verified || stageData.current_performer.verified_badge) && (
                    <span className="absolute -bottom-1.5 -right-1.5 shadow-lg">
                      <VerifiedBadge size="sm" />
                    </span>
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider text-rose-200 border border-white/15">
                      {stageData.current_performer.category || "Main Division"}
                    </span>
                    {stageData.current_performer.registration_reference && (
                      <span className="font-mono text-[11px] text-white/50">
                        Ref: {stageData.current_performer.registration_reference}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-1 font-street text-xl sm:text-3xl font-extrabold uppercase tracking-tight text-white flex items-center gap-2 truncate">
                    <span>{stageData.current_performer.participant_name || stageData.current_performer.user_name}</span>
                    {(stageData.current_performer.is_verified || stageData.current_performer.verified_badge) && (
                      <VerifiedBadge size="sm" />
                    )}
                  </h3>
                  <p className="mt-0.5 text-xs text-rose-200/80 font-medium truncate">
                    🎵 {stageData.current_performer.entry_title || "Official Competition Performance"}
                  </p>
                </div>
              </div>
            </div>

            {/* Lower-Third Breaking News Crawl / Up Next in Wings Ticker */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-black/60 border border-white/10 px-4 py-2.5 font-mono text-xs">
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-x-2 gap-y-1 min-w-0">
                <span className="inline-flex w-full sm:w-auto items-center gap-1 text-amber-400 font-black uppercase tracking-wider shrink-0">
                  <Clock className="size-3.5 text-amber-400" /> UP NEXT IN WINGS:
                </span>
                <span className="text-white font-bold truncate">
                  {nextInWings ? (nextInWings.participant_name || nextInWings.user_name || "Next Competitor") : "Preparing Next Contestant..."}
                </span>
                {nextInWings && (
                  <span className="text-white/50 text-[11px] shrink-0">
                    · Order #{nextInWings.stage_order || (stageData.current_performer.stage_order ? stageData.current_performer.stage_order + 1 : 2)}
                  </span>
                )}
              </div>
              <span className="hidden sm:inline-flex text-[11px] text-white/40 uppercase tracking-widest font-semibold">
                Live Judged Competition
              </span>
            </div>
          </motion.div>
        ) : stageData?.lineup && stageData.lineup.length > 0 && lifecycle.isLive ? (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border-2 border-rose-500/30 bg-gradient-to-r from-rose-500/10 via-[var(--surface)] to-[var(--surface)] p-5 shadow-lg"
          >
            <div className="flex items-center gap-3.5">
              <div className="relative grid size-11 shrink-0 place-items-center rounded-2xl border border-rose-500/40 bg-rose-500/20 text-rose-600 dark:text-rose-400">
                <Radio className="size-6 animate-pulse" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-display font-bold text-rose-800 dark:text-rose-200 text-base">Stage is Live • Intermission</p>
                  <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                    Preparing Next Performer
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                  Admin is preparing the next contestant for the stage. Stay tuned or check the queue order below.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowLineupModal(true)}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/20 px-4 py-2 text-xs font-bold text-rose-800 dark:text-rose-200 hover:bg-rose-500/30 transition-all shadow-md active:scale-95 shrink-0"
            >
              <Users className="size-3.5" />
              <span>Performance Lineup ({stageData.total_participants || stageData.lineup?.length || 0})</span>
            </button>
          </motion.div>
        ) : null}

        {/* ── Registered Contestant Personalized Queue & Backstage Status Card ── */}
        {userQueueInfo && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(
              "mb-8 overflow-hidden rounded-2xl border-2 p-5 shadow-lg",
              userQueueInfo.isCurrent
                ? "border-rose-500 bg-gradient-to-r from-rose-500/20 via-[var(--surface)] to-rose-500/10 shadow-rose-500/20"
                : userQueueInfo.isNextUp
                ? "border-amber-500 bg-gradient-to-r from-amber-500/20 via-[var(--surface)] to-amber-500/10 shadow-amber-500/20 animate-pulse"
                : userQueueInfo.isCompleted
                ? "border-emerald-500/40 bg-gradient-to-r from-emerald-500/15 via-[var(--surface)] to-emerald-500/5 shadow-emerald-500/10"
                : "border-sky-500/40 bg-gradient-to-r from-sky-500/15 via-[var(--surface)] to-indigo-500/10"
            )}
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className={cn(
                  "grid size-12 shrink-0 place-items-center rounded-2xl border shadow-inner",
                  userQueueInfo.isCurrent
                    ? "border-rose-500 bg-rose-500/20 text-rose-600 dark:text-rose-400"
                    : userQueueInfo.isNextUp
                    ? "border-amber-500 bg-amber-500/20 text-amber-700 dark:text-amber-400"
                    : userQueueInfo.isCompleted
                    ? "border-emerald-500 bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                    : "border-sky-500 bg-sky-500/20 text-sky-600 dark:text-sky-400"
                )}>
                  {userQueueInfo.isCurrent ? (
                    <Mic className="size-6 animate-pulse" />
                  ) : userQueueInfo.isNextUp ? (
                    <Zap className="size-6 animate-bounce" />
                  ) : userQueueInfo.isCompleted ? (
                    <CheckCircle2 className="size-6" />
                  ) : (
                    <Clock className="size-6" />
                  )}
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={cn(
                      "rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider",
                      userQueueInfo.isCurrent
                        ? "bg-rose-500 text-white"
                        : userQueueInfo.isNextUp
                        ? "bg-amber-500 text-black"
                        : userQueueInfo.isCompleted
                        ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40"
                        : userQueueInfo.isPresent
                        ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40"
                        : "bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40"
                    )}>
                      {userQueueInfo.isCurrent
                        ? "🎤 You Are On Stage Now!"
                        : userQueueInfo.isNextUp
                        ? "⚡ You Are Next Up (Backstage Alert)"
                        : userQueueInfo.isCompleted
                        ? "✓ Performance Completed"
                        : userQueueInfo.isPresent
                        ? `✓ Checked In · Stage Position #${userQueueInfo.order}`
                        : `⏳ Waiting Check-In · Queue #${userQueueInfo.order}`}
                    </span>

                    <span className="font-mono text-xs font-bold text-[var(--fg)]">
                      {userQueueInfo.aheadCount > 0
                        ? `${userQueueInfo.aheadCount} performer${userQueueInfo.aheadCount === 1 ? "" : "s"} ahead of you`
                        : userQueueInfo.isCurrent
                        ? "Active Performance"
                        : "Ready"}
                    </span>
                  </div>

                  <p className="mt-1 text-xs text-[var(--fg-muted)]">
                    {userQueueInfo.isCurrent
                      ? "The judging panel is actively scoring your live performance. Perform with full energy!"
                      : userQueueInfo.isNextUp
                      ? "Please report backstage immediately with your music/props. You are about to take the stage!"
                      : userQueueInfo.isCompleted
                      ? "Your performance was successfully conducted and reviewed by the judges. Thank you!"
                      : userQueueInfo.isPresent
                      ? `You are checked in and confirmed at #${userQueueInfo.order} in the live stage lineup (${userQueueInfo.aheadCount} performer${userQueueInfo.aheadCount === 1 ? "" : "s"} ahead of you). Please stay prepared near the backstage area.`
                      : `You are registered and currently placed at queue position #${userQueueInfo.order} (${userQueueInfo.presentCount} contestant${userQueueInfo.presentCount === 1 ? "" : "s"} checked in ahead of you). Check in at the entrance desk when you reach the venue to confirm your stage spot!`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowLineupModal(true);
                  scrollToMyLineupRow();
                }}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-4 py-2 text-xs font-semibold text-[var(--fg)] hover:text-[var(--fg)] transition-all shrink-0 hover:border-[var(--brand)]"
              >
                <Zap className="size-3.5 text-amber-700 dark:text-amber-400" />
                <span>Jump to My Position ({userQueueInfo.order}/{userQueueInfo.totalParticipants})</span>
              </button>
            </div>

            {/* Visual Step Map / Queue Flow */}
            <div className="mt-4 pt-3.5 border-t border-white/10">
              <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-[var(--fg-subtle)] mb-2">
                <span>Stage Queue Progression</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-mono">
                  {stageData?.completed_count || 0} of {stageData?.total_participants || userQueueInfo.totalParticipants} performed
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {/* Step 1: Active Stage */}
                <div className={cn(
                  "p-2.5 rounded-xl border flex flex-col gap-1 transition-all",
                  stageData?.has_active_performer
                    ? "border-rose-500/50 bg-rose-500/15 text-rose-800 dark:text-rose-200"
                    : "border-white/10 bg-white/5 text-[var(--fg-subtle)]"
                )}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold uppercase">1. Active Stage</span>
                    <Radio className="size-3 text-rose-600 dark:text-rose-400 animate-pulse" />
                  </div>
                  <p className="font-bold text-[var(--fg)] truncate text-[11.5px]">
                    {stageData?.current_performer?.participant_name || stageData?.current_performer?.user_name || "Stage Idle"}
                  </p>
                  <span className="text-[10px] text-rose-700 dark:text-rose-300 font-medium">Currently Performing</span>
                </div>

                {/* Step 2: Up Next */}
                <div className={cn(
                  "p-2.5 rounded-xl border flex flex-col gap-1 transition-all",
                  userQueueInfo.isNextUp
                    ? "border-amber-400 bg-amber-500/20 text-amber-800 dark:text-amber-200 ring-2 ring-amber-400/50"
                    : "border-white/10 bg-white/5 text-[var(--fg-subtle)]"
                )}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold uppercase">2. Next Performer</span>
                    <Zap className="size-3 text-amber-700 dark:text-amber-400 animate-bounce" />
                  </div>
                  <p className="font-bold text-[var(--fg)] truncate text-[11.5px]">
                    {userQueueInfo.isNextUp ? "You Are Next Up!" : "Calling to Wings"}
                  </p>
                  <span className="text-[10px] text-amber-700 dark:text-amber-300 font-medium">Prepare Backstage</span>
                </div>

                {/* Step 3: Your Position */}
                <div className={cn(
                  "p-2.5 rounded-xl border flex flex-col gap-1 transition-all",
                  userQueueInfo.isCurrent
                    ? "border-rose-400 bg-rose-500/20 text-rose-800 dark:text-rose-100 ring-2 ring-rose-400"
                    : userQueueInfo.isCompleted
                    ? "border-emerald-400 bg-emerald-500/20 text-emerald-800 dark:text-emerald-100"
                    : "border-sky-400/50 bg-sky-500/15 text-sky-800 dark:text-sky-200"
                )}>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold uppercase">3. Your Turn</span>
                    <Crown className="size-3 text-amber-700 dark:text-amber-300" />
                  </div>
                  <p className="font-bold text-[var(--fg)] truncate text-[11.5px]">
                    {userQueueInfo.isCurrent ? "Performing Now" : userQueueInfo.isCompleted ? "Completed" : `Queue #${userQueueInfo.order}`}
                  </p>
                  <span className="text-[10px] text-sky-700 dark:text-sky-300 font-medium">
                    {userQueueInfo.isCurrent ? "On Stage" : userQueueInfo.isCompleted ? "Scored by Jury" : `${userQueueInfo.aheadCount} Ahead`}
                  </span>
                </div>

                {/* Step 4: Lineup Sequence */}
                <div className="p-2.5 rounded-xl border border-white/10 bg-white/5 flex flex-col gap-1 text-[var(--fg-subtle)]">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold uppercase">4. Sequence</span>
                    <Users className="size-3 text-[var(--brand)]" />
                  </div>
                  <p className="font-bold text-[var(--fg)] truncate text-[11.5px]">
                    {userQueueInfo.totalParticipants} In Lineup
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowLineupModal(true)}
                    className="text-[10px] text-[var(--brand)] hover:underline font-bold text-left cursor-pointer"
                  >
                    Open Full Map &rarr;
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* ── Confirmed Registration Pass & Venue Check-In Card ── */}
        {enrollmentInfo && !userQueueInfo && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8 relative overflow-hidden rounded-3xl border border-emerald-500/40 bg-gradient-to-br from-emerald-500/15 via-[var(--surface)] to-indigo-500/15 p-5 sm:p-6 shadow-xl shadow-black/25"
          >
            <div className="pointer-events-none absolute -left-10 -top-10 size-36 rounded-full bg-emerald-500/15 blur-3xl" />
            <div className="relative flex flex-col gap-4">
              {/* Top status pill row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-emerald-500/20 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 shadow-sm">
                    <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                    You Are Registered
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/40 bg-indigo-500/20 px-3 py-1 text-[10.5px] font-bold uppercase tracking-wider text-indigo-800 dark:text-indigo-200">
                    <MapPin className="size-3 text-indigo-700 dark:text-indigo-300" />
                    Venue Check-In Pending
                  </span>
                  {(enrollmentInfo?.category || selectedCategory) && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[10.5px] font-bold text-amber-700 dark:text-amber-300">
                      <Trophy className="size-3 text-amber-700 dark:text-amber-400" />
                      {enrollmentInfo?.category || selectedCategory}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowLineupModal(true)}
                  className="hidden sm:inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/15 bg-[var(--surface-2)] px-4 py-2 text-xs font-semibold text-[var(--fg)] hover:border-indigo-400/50 hover:text-[var(--fg)] transition-all shrink-0"
                >
                  <Users className="size-3.5 text-indigo-700 dark:text-indigo-300" />
                  <span>View Present Lineup ({stageData?.lineup?.length || 0})</span>
                </button>
              </div>

              {/* Hero Confirmation Number Ticket Box */}
              {enrollmentInfo.reference && (
                <RegistrationPassHighlight reference={enrollmentInfo.reference} />
              )}

              {/* Clear Registration Confirmation Copy */}
              <div className="flex items-start gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-indigo-400/35 bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 mt-0.5">
                  <Ticket className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="font-display font-bold text-sm sm:text-base text-[var(--fg)]">
                    You are registered! Show this confirmation number at the venue entrance.
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--fg-muted)]">
                    Visit the reception desk so admin can mark your attendance and confirm your entry into the live stage performance lineup.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowLineupModal(true)}
                className="sm:hidden inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/15 bg-[var(--surface-2)] px-4 py-2.5 text-xs font-semibold text-[var(--fg)] hover:text-[var(--fg)] transition-all"
              >
                <Users className="size-3.5 text-indigo-700 dark:text-indigo-300" />
                <span>View Present Lineup ({stageData?.lineup?.length || 0})</span>
              </button>
            </div>
          </motion.div>
        )}

        {/* Live Competition Announcement Banner */}
        {lifecycle.isLive && !isResultsPublished && !stageData?.has_active_performer && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border-2 border-rose-500/40 bg-gradient-to-r from-rose-500/15 via-[var(--surface)] to-[var(--surface)] p-5 shadow-lg"
          >
            <div className="flex items-center gap-3.5">
              <div className="relative grid size-11 shrink-0 place-items-center rounded-2xl border border-rose-500/40 bg-rose-500/20 text-rose-600 dark:text-rose-400">
                <Radio className="size-6 animate-pulse" />
                <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-rose-500 animate-ping" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-display font-bold text-rose-800 dark:text-rose-200 text-base">Competition is LIVE NOW!</p>
                  <span className="rounded-full bg-rose-500/25 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                    Live Scoring
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                  The contest started on {comp.start_date ? formatEventDate(comp.start_date) : "event day"}. Follow real-time scores and performances below.
                </p>
              </div>
            </div>
            <a
              href="#contestants-section"
              className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 transition-all shadow-md active:scale-95 shrink-0"
            >
              View Live Contestants ↓
            </a>
          </motion.div>
        )}

        {/* Registration Closed Notice Banner */}
        {lifecycle.isRegClosed && !lifecycle.isLive && !lifecycle.isEnded && !isResultsPublished && step !== "done" && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 rounded-2xl border border-amber-500/35 bg-gradient-to-r from-amber-500/10 via-[var(--surface)] to-[var(--surface)] p-4 shadow-sm"
          >
            <div className="flex items-center gap-3">
              <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-400">
                <Clock className="size-5" />
              </div>
              <div>
                <p className="font-display font-bold text-amber-950 dark:text-amber-200 text-sm">
                  Registration Window Closed
                </p>
                <p className="text-xs text-[var(--fg-muted)]">
                  {comp.registration_deadline ? `Closed on ${formatEventDate(comp.registration_deadline)}. ` : ""}
                  {comp.start_date ? `Competition commences on ${formatEventDate(comp.start_date)}${comp.start_time || comp.time ? ` at ${comp.start_time || comp.time}` : ""}.` : ""}
                </p>
              </div>
            </div>
            <a
              href="#contestants-section"
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-amber-600/40 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-500/25 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-200 dark:hover:bg-amber-500/30 transition-colors shrink-0"
            >
              Registered Entries ↓
            </a>
          </motion.div>
        )}

        {/* Enrolled & Audition Entry Submitted Banner (Shows when user has submitted, replacing bulky right card) */}
        {step === "done" && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8 overflow-hidden rounded-2xl border border-emerald-600/35 bg-gradient-to-br from-emerald-500/15 via-[var(--surface)] to-[var(--surface)] p-5 shadow-lg"
          >
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="flex items-start sm:items-center gap-3.5">
                <div className="grid size-12 shrink-0 place-items-center rounded-2xl border border-emerald-600/40 bg-emerald-500/20 text-emerald-700 dark:border-emerald-500/40 dark:text-emerald-400 shadow-sm">
                  <CheckCircle2 className="size-6" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display font-bold text-sm sm:text-base text-emerald-900 dark:text-emerald-200">
                      You Are Registered &amp; Entry Submitted
                    </span>
                    <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                      {isResultsPublished ? "Completed & Judged" : "Confirmed"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--fg-muted)]">
                    Your registration and audition entry are securely recorded.
                  </p>
                </div>
              </div>

              {enrollmentInfo?.reference && (
                <div className="mt-3 md:mt-0">
                  <RegistrationPassHighlight reference={enrollmentInfo.reference} compact />
                </div>
              )}

              {/* Status Badges & Quick Action Pills */}
              <div className="flex flex-wrap items-center gap-2.5 pt-2 md:pt-0">

                {(enrollmentInfo?.category || selectedCategory) && (
                  <div className="rounded-xl border border-amber-600/35 bg-amber-500/15 px-3 py-1.5 text-xs text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-300">
                    <span className="font-semibold flex items-center gap-1.5">
                      <Trophy className="size-3.5 text-amber-700 dark:text-amber-400" />
                      Division: {enrollmentInfo?.category || selectedCategory}
                    </span>
                  </div>
                )}

                {enrollmentInfo?.cash_payment && (
                  <div className="rounded-xl border border-amber-600/35 bg-amber-500/15 px-3 py-1.5 text-xs text-amber-900 dark:border-amber-500/35 dark:bg-amber-500/10 dark:text-amber-300">
                    <span className="font-semibold flex items-center gap-1.5">
                      <Banknote className="size-3.5 text-amber-700 dark:text-amber-400" />
                      Cash on Spot (₹{comp.participation_fee || comp.fee} at Venue)
                    </span>
                  </div>
                )}

                {enrollmentInfo?.submitted_at && (
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs">
                    <span className="text-[var(--fg-subtle)] mr-1.5">Submitted:</span>
                    <span className="text-[var(--fg)] font-medium">{formatEventDate(enrollmentInfo.submitted_at)}</span>
                  </div>
                )}

                {enrollmentInfo?.rank && (
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-1.5 text-xs">
                    <span className="text-[var(--fg-subtle)] mr-1.5">Rank:</span>
                    <span className="font-display font-bold text-[var(--accent)]">#{enrollmentInfo.rank}</span>
                  </div>
                )}

                {userCert && (
                  <button
                    onClick={handleDownloadCert}
                    disabled={downloadingCert}
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-600/40 bg-amber-500/15 px-3.5 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-500/25 dark:border-amber-500/40 dark:text-amber-300 transition-colors"
                  >
                    {downloadingCert ? <Loader2 className="size-3.5 animate-spin" /> : <Award className="size-3.5" />}
                    Certificate
                  </button>
                )}

                {isResultsPublished ? (
                  <Link
                    href={`/leaderboard?competition=${id}`}
                    className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold text-[var(--on-accent)] shadow-md"
                    style={{ background: "var(--grad-brand)" }}
                  >
                    <Trophy className="size-3.5" /> View Official Leaderboard
                  </Link>
                ) : (
                  <>
                    {fields.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setFiles({});
                          setSubmissionTitle(enrollmentInfo?.title || "");
                          setSubmissionDescription(enrollmentInfo?.description || "");
                          setIsEditingSubmission(true);
                          setStep("submit");
                          setMsg(null);
                          setTimeout(() => {
                            document.getElementById("register-action")?.scrollIntoView({ behavior: "smooth", block: "start" });
                          }, 80);
                        }}
                        className="cursor-pointer inline-flex items-center gap-1.5 rounded-full border border-violet-400/50 bg-violet-500/20 px-4 py-1.5 text-xs font-bold text-violet-800 dark:text-violet-100 hover:bg-violet-500/35 transition-colors shadow-xs"
                      >
                        <Upload className="size-3.5 text-violet-700 dark:text-violet-300" />
                        <span>Replace / Edit Entry</span>
                      </button>
                    )}
                    <Link
                      href={`/leaderboard?competition=${id}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-semibold text-[var(--fg)] hover:border-[var(--border-strong)]"
                    >
                      Leaderboard →
                    </Link>
                  </>
                )}
              </div>
            </div>

            {/* Uploaded Artwork / Video / Track Live Preview */}
            {(enrollmentInfo?.audio_url || enrollmentInfo?.video_url || enrollmentInfo?.submission_url || enrollmentInfo?.submission_files) && (() => {
              const previewMedia = classifyEntryMedia({
                files: enrollmentInfo.submission_files,
                audio_url: enrollmentInfo.audio_url,
                video_url: enrollmentInfo.video_url,
                submission_url: enrollmentInfo.submission_url,
              });
              if (!previewMedia.url) return null;
              return (
                <div className="mt-4 rounded-xl border border-emerald-500/25 bg-black/30 p-3 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    <span className="inline-flex items-center gap-2">
                      {previewMedia.kind === "image" ? (
                        <ImageIcon className="size-4 text-pink-400" />
                      ) : previewMedia.kind === "video" || previewMedia.kind === "youtube" ? (
                        <Film className="size-4 text-rose-400" />
                      ) : (
                        <Music className="size-4 text-emerald-400" />
                      )}
                      <span>Your Submitted Entry{enrollmentInfo.title ? `: ${enrollmentInfo.title}` : ""}</span>
                    </span>
                    <a
                      href={previewMedia.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:underline"
                    >
                      <ExternalLink className="size-3" /> Open
                    </a>
                  </div>
                  {previewMedia.kind === "image" ? (
                    <img
                      src={previewMedia.url}
                      alt={enrollmentInfo.title || "Submitted artwork"}
                      className="max-h-56 w-auto rounded-xl border border-white/10 object-contain bg-black"
                    />
                  ) : previewMedia.kind === "video" ? (
                    <video
                      controls
                      playsInline
                      preload="metadata"
                      src={previewMedia.playableUrl}
                      className="max-h-60 w-full rounded-xl bg-black"
                    />
                  ) : previewMedia.kind === "youtube" ? (
                    <div className="aspect-video w-full max-w-md overflow-hidden rounded-xl bg-black">
                      <iframe src={previewMedia.playableUrl} className="size-full" allowFullScreen title="Submitted Video" />
                    </div>
                  ) : previewMedia.kind === "audio" ? (
                    <audio controls src={previewMedia.url} className="w-full h-8" />
                  ) : (
                    <a
                      href={previewMedia.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-sky-700 dark:text-sky-300 hover:underline truncate"
                    >
                      <ExternalLink className="size-3.5 shrink-0" />
                      <span className="truncate">{previewMedia.url}</span>
                    </a>
                  )}
                </div>
              );
            })()}
          </motion.div>
        )}

        <StaggerGroup className="flex flex-wrap gap-2.5">
          {comp.prize && (
            <StaggerItem>
              <span className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-bold text-[var(--on-accent)] shadow-sm" style={{ background: "var(--grad-brand)" }}>
                <Trophy className="size-3.5" aria-hidden /> {comp.prize}
              </span>
            </StaggerItem>
          )}

          {comp.start_date && (
            <StaggerItem>
              <span className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12px] font-semibold",
                lifecycle.isLive
                  ? "border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]"
              )}>
                <Calendar className={cn("size-3.5", lifecycle.isLive ? "text-rose-600 dark:text-rose-400 animate-pulse" : "text-[var(--accent)]")} aria-hidden />{" "}
                {lifecycle.isLive ? "Live right now" : `Starts ${formatEventDate(comp.start_date)}${comp.start_time || comp.time ? ` at ${comp.start_time || comp.time}` : ""}`}
              </span>
            </StaggerItem>
          )}

          {comp.registration_deadline ? (
            <StaggerItem>
              <span className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12px] font-semibold",
                lifecycle.isRegClosed
                  ? "border-amber-600/35 bg-amber-500/15 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]"
              )}>
                <Clock className={cn("size-3.5", lifecycle.isRegClosed ? "text-amber-700 dark:text-amber-400" : "text-[var(--fg-subtle)]")} aria-hidden />{" "}
                {lifecycle.isRegClosed
                  ? `Registration closed ${formatEventDate(comp.registration_deadline)}`
                  : `Registration closes ${formatEventDate(comp.registration_deadline)}`}
              </span>
            </StaggerItem>
          ) : comp.registration_start_date && lifecycle.isRegUpcoming ? (
            <StaggerItem>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-600/35 bg-sky-500/12 px-3.5 py-1.5 text-[12px] font-semibold text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300">
                <Calendar className="size-3.5 text-sky-700 dark:text-sky-400" aria-hidden />{" "}
                Registration opens {formatEventDate(comp.registration_start_date)}
              </span>
            </StaggerItem>
          ) : (
            <StaggerItem>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/35 bg-emerald-500/12 px-3.5 py-1.5 text-[12px] font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                <Clock className="size-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden /> Open entry (No deadline)
              </span>
            </StaggerItem>
          )}

          {comp.submission_deadline && (
            <StaggerItem>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-600/35 bg-amber-500/15 px-3.5 py-1.5 text-[12px] font-semibold text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                <Calendar className="size-3.5 text-amber-700 dark:text-amber-400" aria-hidden /> Submissions due {formatEventDate(comp.submission_deadline)}
              </span>
            </StaggerItem>
          )}

          {(comp.min_age || comp.max_age) && (
            <StaggerItem>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--fg)]">
                <ShieldCheck className="size-3.5 text-[var(--fg-subtle)]" aria-hidden /> Age {comp.min_age ?? 0}{comp.max_age ? `–${comp.max_age}` : "+"}
              </span>
            </StaggerItem>
          )}

          {isVotingOpen && (
            <StaggerItem>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-600/35 bg-rose-500/12 px-3 py-1.5 text-[12px] font-bold text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-400">
                <Radio className="size-3.5 animate-pulse text-rose-600 dark:text-rose-400" /> Live Voting Active
              </span>
            </StaggerItem>
          )}

          <StaggerItem>
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-full border border-amber-600/40 bg-amber-500/15 hover:bg-amber-500/25 px-3.5 py-1.5 text-[12px] font-extrabold text-amber-900 hover:text-amber-950 dark:border-amber-400/40 dark:text-amber-200 dark:hover:text-white transition-all active:scale-95 shadow-xs group"
            >
              <Share2 className="size-3.5 text-amber-700 dark:text-amber-400 group-hover:scale-110 transition-transform" />
              <span>Share Competition</span>
            </button>
          </StaggerItem>
        </StaggerGroup>



        {comp.description && (
          <Reveal className="mt-8">
            <SectionLabel>About</SectionLabel>
            <div className="mt-4">
              <FormattedDescription content={comp.description} collapsible={true} />
            </div>
          </Reveal>
        )}

        {renderRules()}

        {comp.judge_scoring_enabled !== false && !!comp.judging_criteria?.length && (
          <Reveal className="mt-8">
            <SectionLabel>Judging criteria</SectionLabel>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {comp.judging_criteria.map((c, i) => (
                <div key={i} className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-[13.5px] font-medium">
                      <Gavel className="size-4 text-[var(--accent)]" aria-hidden /> {c.name}
                    </span>
                    {c.max_score != null && (
                      <span className="font-display text-sm font-bold text-[var(--accent)]">
                        /{c.max_score} pts
                      </span>
                    )}
                  </div>
                  {c.description && (
                    <p className="mt-1.5 text-[11px] text-[var(--fg-subtle)]">{c.description}</p>
                  )}
                </div>
              ))}
            </div>
          </Reveal>
        )}

        {!!fields.length && (
          <Reveal className="mt-8">
            <SectionLabel>Required Submissions</SectionLabel>
            <ul className="mt-3 grid gap-2.5">
              {fields.map((f, i) => {
                const kind = classifySubmissionField(f, comp);
                return (
                  <li key={i} className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-[13px]">
                    {kind === "image" ? (
                      <ImageIcon className="size-4 shrink-0 text-[var(--accent)] mt-0.5" />
                    ) : kind === "video_upload" || kind === "video_hybrid" || kind === "link" ? (
                      <Film className="size-4 shrink-0 text-[var(--accent)] mt-0.5" />
                    ) : kind === "audio" ? (
                      <Music className="size-4 shrink-0 text-[var(--accent)] mt-0.5" />
                    ) : (
                      <ListChecks className="size-4 shrink-0 text-[var(--accent)] mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[var(--fg)]">{f.label || f.name}</span>
                        {f.required !== false && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent)]">Required</span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[var(--fg-subtle)]">
                        {f.description
                          ? f.description
                          : kind === "image"
                          ? "Upload artwork or drawing image (PNG, JPG, JPEG, WEBP, GIF)"
                          : kind === "video_upload"
                          ? "Upload video file directly (MP4, MOV, AVI, MKV, WEBM, M4V, MPEG, 3GP)"
                          : kind === "video_hybrid"
                          ? "Upload a video file (MP4/MOV/AVI/MKV) or submit a YouTube link"
                          : kind === "link"
                          ? "Accepts YouTube or Google Drive performance link"
                          : kind === "audio"
                          ? "Accepts any audio or music file (MP3, WAV, M4A, WhatsApp Audio, etc.)"
                          : "Upload portfolio document, images, or submission file"}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Reveal>
        )}

        {/* ── Public Submissions Gallery (Artworks, Videos & Audience Voting) ── */}
        <PublicSubmissionsGallery
          compId={id}
          comp={comp}
          user={user}
          isParticipant={isParticipant}
          isVotingOpen={isVotingOpen}
          activeRound={roundsData?.rounds?.length > 1 ? leaderboardRound : undefined}
          onRoundChange={handleRoundChange}
          hideLiveVotes={isArtComp && !isScorePublic && !isResultsPublished}
          votedSet={voted}
          votingId={votingId}
          onVote={doVote}
          refreshKey={galleryRefreshKey}
        />

        {/* ── Standings + voting ── */}
        <div id="voting" className="scroll-mt-28" />
        <div id="contestants-section" className="scroll-mt-28">
          <Reveal className="mt-12">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <div className="flex min-w-0 items-center gap-2">
              <SectionLabel>Leaderboard & Standings</SectionLabel>
              {isVotingOpen ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                  <Radio className="size-2.5 animate-pulse" /> Live
                </span>
              ) : (
                <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[10px] font-medium text-[var(--fg-subtle)]">
                  Provisional
                </span>
              )}
            </div>
            {isResultsPublished ? (
              <Link href={`/leaderboard?competition=${id}`} className="text-[12.5px] font-bold text-[var(--accent)] hover:underline whitespace-nowrap">
                View Official Leaderboard →
              </Link>
            ) : !(isArtComp && !isScorePublic) ? (
              <Link href={`/leaderboard?competition=${id}`} className="text-[12.5px] font-semibold text-[var(--accent)] hover:underline whitespace-nowrap">
                Full leaderboard →
              </Link>
            ) : null}
          </div>

          {/* Tournament Rounds selector — only shown here when no top visual gallery toggle exists (prevents duplicate toggles) */}
          {!hasVisualGallery && roundsData && Array.isArray(roundsData.rounds) && roundsData.rounds.length > 1 && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--fg-subtle)] mr-1 shrink-0">Stage:</span>
              {roundsData.rounds.map((rd: any) => {
                const isSel = leaderboardRound === rd.round_number;
                const isLiveActive = rd.round_number === (roundsData?.current_round ?? 1);
                const isDone = rd.status === "COMPLETED";
                return (
                  <button
                    key={rd.round_number}
                    type="button"
                    onClick={() => handleRoundChange(rd.round_number)}
                    className={cn(
                      "cursor-pointer flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all shadow-2xs",
                      isSel
                        ? "border-[#ff6a2b] bg-[#ff6a2b]/20 text-orange-700 dark:text-orange-200 ring-2 ring-[#ff6a2b]/35 font-black shadow-sm"
                        : "border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                    )}
                  >
                    <span>{rd.name || `Round ${rd.round_number}`}</span>
                    {isLiveActive ? (
                      <span className="rounded-full bg-[#ff6a2b]/20 border border-[#ff6a2b]/40 px-1.5 py-0.2 text-[9px] font-extrabold text-[#ff6a2b]">
                        Active
                      </span>
                    ) : isDone ? (
                      <span className="rounded-full bg-slate-500/20 border border-slate-500/30 px-1.5 py-0.2 text-[9px] font-bold text-slate-700 dark:text-slate-300">
                        Completed
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}

          {/* Category Filter Pills (Sub-Junior, Junior, Senior) */}
          {leaderboardCategories.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pb-1">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--fg-subtle)] mr-1 shrink-0">Category:</span>
              <button
                type="button"
                onClick={() => setLeaderboardCategory("ALL")}
                className={cn(
                  "cursor-pointer rounded-full px-3 py-1 text-xs font-bold transition-all whitespace-nowrap",
                  leaderboardCategory === "ALL"
                    ? "bg-[var(--accent)] text-white shadow-sm font-black"
                    : "border border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                )}
              >
                All Categories ({rows.length})
              </button>
              {leaderboardCategories.map((cat) => {
                const count = rows.filter(
                  (r) => (r.category || "General").trim().toLowerCase() === cat.trim().toLowerCase()
                ).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setLeaderboardCategory(cat)}
                    className={cn(
                      "cursor-pointer rounded-full px-3 py-1 text-xs font-bold transition-all whitespace-nowrap",
                      leaderboardCategory === cat
                        ? "bg-violet-600 text-white shadow-sm font-black"
                        : "border border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg-muted)] hover:text-violet-700 dark:hover:text-violet-300"
                    )}
                  >
                    {cat} {count > 0 ? `(${count})` : ""}
                  </button>
                );
              })}
            </div>
          )}

          {!isScorePublic ? (
            <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 text-center">
              <Lock className="size-6 text-amber-500 mb-2" />
              <p className="text-sm font-bold text-[var(--fg)]">
                {isArtComp || isVoteOnly ? "Leaderboard is hidden until results are published" : "Scores are currently private"}
              </p>
              <p className="mt-1 text-xs text-[var(--fg-muted)] max-w-sm">
                {isArtComp || isVoteOnly
                  ? (isVotingOpen
                      ? "Public voting is currently live! The category-wise leaderboard and winners (1st, 2nd, 3rd) will be revealed once Admin publishes the official results."
                      : "The category-wise leaderboard and winners (1st, 2nd, 3rd) will be revealed once voting completes and Admin publishes the official results.")
                  : "Judges are evaluating live performances. Full scores and rankings will be revealed once the official results are published."}
              </p>
            </div>
          ) : lbLoading && displayedRows.length === 0 ? (
            <div className="mt-4 space-y-2.5">
              <div className="skeleton h-14 rounded-2xl" />
              <div className="skeleton h-14 rounded-2xl" />
            </div>
          ) : displayedRows.length === 0 ? (
            <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-2)]/40 p-8 text-center backdrop-blur-sm">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-[var(--surface-3)] text-[var(--fg-muted)] mb-3">
                <Trophy className="size-6 text-[var(--accent)]" />
              </div>
              <p className="text-sm font-semibold text-[var(--fg)]">
                {leaderboardRound > 1
                  ? `Round ${leaderboardRound} standings in preparation`
                  : "Live standings pending"}
              </p>
              <p className="mt-1 text-xs text-[var(--fg-muted)] max-w-sm">
                {leaderboardRound > 1
                  ? `Contestants are actively performing for Round ${leaderboardRound}. Switch to Round 1 above to review preliminary stage results.`
                  : isVoteOnly || isArtComp
                  ? "Official vote-based standings and winners will appear here once Admin publishes the results."
                  : "Official scores and rankings will appear here as contestants perform and judges score entries."}
              </p>
              {leaderboardRound > 1 && (
                <button
                  type="button"
                  onClick={() => handleRoundChange(1)}
                  className="mt-3 cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 transition-all"
                >
                  View Round 1 Standings →
                </button>
              )}
            </div>
          ) : (
            <div className="mt-4 flex flex-col gap-3">
              {/* ── Prominent VIP Competitor Score Highlight Card (Pinned Exclusively for Scored Competitor) ── */}
              {selfLeaderboardRow && (
                <div className="relative overflow-hidden rounded-3xl border-2 border-amber-400/80 bg-gradient-to-r from-amber-950/50 via-neutral-900/90 to-amber-950/40 p-5 sm:p-6 shadow-[0_0_40px_rgba(251,191,36,0.35)] backdrop-blur-xl">
                  {/* Luxury Background Glow */}
                  <div className="absolute top-0 right-0 -mr-16 -mt-16 w-56 h-56 rounded-full bg-amber-400/15 blur-3xl pointer-events-none" />
                  <div className="absolute bottom-0 left-0 -ml-16 -mb-16 w-56 h-56 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />

                  {/* Header Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-400/30 pb-3 mb-4">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-xs font-black uppercase tracking-wider text-slate-950 shadow-md">
                        <Trophy className="size-3.5 fill-current" /> YOUR OFFICIAL SCORE &amp; STANDING
                      </span>
                      <span className="hidden sm:inline-flex rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                        {isVoteOnly ? "Ranked by Public Votes" : "Scored by Jury"}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-mono">
                      <span className="rounded-lg bg-black/60 border border-amber-400/40 px-2.5 py-1 font-bold text-amber-300">
                        CATEGORY #{selfLeaderboardRow.category_rank || selfLeaderboardRow.rank || 1}
                      </span>
                      <span className="rounded-lg bg-black/60 border border-white/15 px-2.5 py-1 text-white/70">
                        OVERALL #{selfLeaderboardRow.rank ?? "—"}
                      </span>
                    </div>
                  </div>

                  {/* Main Competitor Profile & Big Score Display */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                    {/* Competitor Identity */}
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="relative shrink-0">
                        {(selfLeaderboardRow as any).avatar || (selfLeaderboardRow as any).user_photo ? (
                          <img
                            src={imageFor((selfLeaderboardRow as any).avatar || (selfLeaderboardRow as any).user_photo, 1)}
                            alt={selfLeaderboardRow.name || user?.name || "Competitor"}
                            className="size-16 sm:size-20 rounded-2xl object-cover border-2 border-amber-400 shadow-[0_0_20px_rgba(251,191,36,0.4)]"
                          />
                        ) : (
                          <div className="grid size-16 sm:size-20 place-items-center rounded-2xl border-2 border-amber-400 bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 font-black text-2xl shadow-[0_0_20px_rgba(251,191,36,0.4)]">
                            {((selfLeaderboardRow.name || user?.name || "C")[0] || "C").toUpperCase()}
                          </div>
                        )}
                        {((selfLeaderboardRow as any).is_verified || (selfLeaderboardRow as any).verified_badge || user?.is_verified) && (
                          <span className="absolute -bottom-1 -right-1 shadow-md">
                            <VerifiedBadge size="sm" />
                          </span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-street text-xl sm:text-2xl font-extrabold uppercase text-white truncate">
                            {selfLeaderboardRow.name || user?.name || "You"}
                          </p>
                          {((selfLeaderboardRow as any).is_verified || (selfLeaderboardRow as any).verified_badge || user?.is_verified) && (
                            <VerifiedBadge size="xs" />
                          )}
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                          <span className="rounded-md bg-amber-400/15 border border-amber-400/30 px-2 py-0.5 text-amber-300 font-bold">
                            Division: {selfLeaderboardRow.category || "General"}
                          </span>
                          {(selfLeaderboardRow as any).registration_reference && (
                            <span className="font-mono text-white/50">
                              Ref: {(selfLeaderboardRow as any).registration_reference}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Prominent Score Numbers */}
                    <div className="flex flex-wrap items-center gap-4 sm:gap-6 bg-black/40 border border-amber-400/30 rounded-2xl p-4 sm:px-6">
                      {!isVoteOnly && selfLeaderboardRow.judge_score != null && Number(selfLeaderboardRow.judge_score) > 0 && (
                        <div>
                          <span className="block text-[10px] font-mono uppercase tracking-wider text-amber-300/80 font-bold">
                            Official Jury Score
                          </span>
                          <span className="font-street text-3xl sm:text-4xl font-black text-amber-300 drop-shadow-[0_0_15px_rgba(251,191,36,0.5)]">
                            ★ {Number(selfLeaderboardRow.judge_score).toFixed(1)}
                            <span className="text-xs font-sans text-amber-400/80 font-bold ml-1">pts</span>
                          </span>
                        </div>
                      )}

                      {selfLeaderboardRow.audience_votes != null && Number(selfLeaderboardRow.audience_votes) > 0 && (
                        <div className="border-l border-white/10 pl-4 sm:pl-6">
                          <span className="block text-[10px] font-mono uppercase tracking-wider text-emerald-400/80 font-bold">
                            Audience Votes
                          </span>
                          <span className="font-street text-2xl sm:text-3xl font-black text-emerald-400">
                            {nf(selfLeaderboardRow.audience_votes)}
                          </span>
                        </div>
                      )}

                      {(selfLeaderboardRow.final_score != null && Number(selfLeaderboardRow.final_score) > 0) && (
                        <div className="border-l border-white/10 pl-4 sm:pl-6">
                          <span className="block text-[10px] font-mono uppercase tracking-wider text-white/60 font-bold">
                            Grand Score
                          </span>
                          <span className="font-street text-3xl sm:text-4xl font-black text-white">
                            {nf(selfLeaderboardRow.final_score)}
                            <span className="text-xs font-sans text-amber-400 font-bold ml-1">total</span>
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Footnote: Exclusively for Competitor */}
                  <div className="mt-4 pt-3 border-t border-white/10 flex items-center justify-between text-[11px] font-mono text-white/50">
                    <span>📌 Pinned exclusively for your account. Complete competition standings are listed below.</span>
                    <span className="text-amber-400 font-bold">LIVE CERTIFIED</span>
                  </div>
                </div>
              )}

              <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] shadow-md">
              {(showAllLeaderboard ? displayedRows : displayedRows.slice(0, 12)).map((r, i) => {
                const pid = r.participant_id || r.email || "";
                  const rRank = r.rank ?? i + 1;
                  const hasAnyPoints = Number(r.final_score ?? 0) > 0 || Number(r.audience_votes ?? 0) > 0 || Number(r.judge_score ?? 0) > 0;
                  const top = hasAnyPoints && rRank <= 3;
                const uEm = (user?.email || "").toLowerCase().trim();
                const uRef = (enrollmentInfo?.reference || "").toLowerCase().trim();
                const rAny = r as any;
                const isSelfRow =
                  (uEm && (
                    (r.email || "").toLowerCase().trim() === uEm ||
                    (r.participant_id || "").toLowerCase().trim() === uEm ||
                    (rAny.user_email || "").toLowerCase().trim() === uEm
                  )) ||
                  (uRef && (
                    (rAny.registration_reference || "").toLowerCase().trim() === uRef ||
                    (rAny.reference || "").toLowerCase().trim() === uRef
                  ));

                const isEliminated = String(r.round_status || "").toUpperCase() === "ELIMINATED";
                const isFinalist = !isEliminated && (leaderboardRound > 1 || r.is_advancing === true);

                return (
                  <div
                    key={pid + i}
                    className={cn(
                      "flex items-center gap-3 border-t border-[var(--border)] px-4 py-3 first:border-t-0 transition-colors",
                      isSelfRow
                        ? "bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-transparent border-y-2 border-amber-400 ring-2 ring-amber-400/40 relative z-10 shadow-md"
                        : "hover:bg-[var(--surface-2)]/50"
                    )}
                  >
                    {hasAnyPoints && (r.rank ?? i + 1) === 1 ? (
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-amber-300 via-amber-500 to-yellow-600 text-slate-950 font-black text-[11px] shadow-[0_0_8px_rgba(245,158,11,0.5)] ring-1 ring-amber-400/40">
                        1
                      </span>
                    ) : hasAnyPoints && (r.rank ?? i + 1) === 2 ? (
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-slate-100 via-slate-300 to-slate-400 text-slate-900 font-bold text-[11px] shadow-[0_0_6px_rgba(203,213,225,0.4)] ring-1 ring-slate-300/40">
                        2
                      </span>
                    ) : hasAnyPoints && (r.rank ?? i + 1) === 3 ? (
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-gradient-to-br from-amber-600 via-orange-700 to-amber-900 text-amber-50 font-bold text-[11px] shadow-[0_0_6px_rgba(180,83,9,0.35)] ring-1 ring-amber-700/40">
                        3
                      </span>
                    ) : (
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--surface-2)] text-[var(--fg-muted)] font-semibold text-[11px]">
                        {hasAnyPoints ? (r.rank ?? i + 1) : "—"}
                      </span>
                    )}
                    <img src={imageFor(r.profile_photo, i)} alt="" className="size-9 shrink-0 rounded-full object-cover" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="truncate text-[13.5px] font-semibold leading-tight flex items-center gap-1">
                          <span>{r.name || "—"}</span>
                          {(r.is_verified || r.verified_badge || (isSelfRow && user?.is_verified)) && (
                            <VerifiedBadge size="xs" />
                          )}
                          {top && i === 0 && <Crown className="ml-0.5 inline size-3.5 text-[var(--accent)]" aria-hidden />}
                        </p>
                        {isSelfRow && (
                          <span className="rounded-md bg-amber-400 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-slate-950 shadow-xs">
                            You
                          </span>
                        )}
                        {r.category && (
                          <span className="rounded-full bg-violet-500/15 border border-violet-500/30 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                            {r.category}
                          </span>
                        )}
                        {isFinalist ? (
                          <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-extrabold text-amber-700 dark:text-amber-300 flex items-center gap-1">
                            <span>👑</span>
                            <span>{leaderboardRound === 2 ? "Semi-Finalist" : leaderboardRound > 2 ? "Finalist" : "Qualifier"}</span>
                          </span>
                        ) : isEliminated ? (
                          <span className="rounded-full bg-[var(--surface-2)] border border-[var(--border)] px-2 py-0.5 text-[10px] font-bold text-[var(--fg-subtle)]">
                            Eliminated
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-[11px] text-[var(--fg-subtle)] flex-wrap">
                        {(() => {
                          const weightedVotes = Number(r.audience_votes ?? 0);
                          const actualVotes = Number((r as any).vote_count ?? (r as any).raw_vote_count ?? weightedVotes);
                          const hasWeightDiff = (r as any).vote_count != null && actualVotes !== weightedVotes;
                          return (
                            <span
                              className="font-bold text-emerald-700 dark:text-emerald-400"
                              title={hasWeightDiff ? "Weighted vote points based on CMS voting power settings" : undefined}
                            >
                              {hasWeightDiff
                                ? `${nf(actualVotes)} ${actualVotes === 1 ? "vote" : "votes"} (${nf(weightedVotes)} pts)`
                                : `${nf(weightedVotes)} ${weightedVotes === 1 ? "vote" : "votes"}`}
                            </span>
                          );
                        })()}
                        {!isVoteOnly && r.judge_score != null && Number(r.judge_score) > 0 && (
                          <span>• Judge: <strong className="text-[var(--fg)]">{r.judge_score} pts</strong></span>
                        )}
                        {!isVoteOnly && (r.final_score != null && Number(r.final_score) > 0) && (
                          <span>• Total: <strong className="text-amber-800 dark:text-amber-400 font-bold">{nf(r.final_score)} pts</strong></span>
                        )}
                      </div>
                    </div>
                    {isVotingOpen ? (
                      isSelfRow ? (
                        <span className="inline-flex shrink-0 items-center rounded-full border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-[11px] font-black text-amber-900 dark:text-amber-300">
                          Your Entry
                        </span>
                      ) : (
                        (() => {
                          const hasVotedRow = voted.has(pid) || voted.has(pid.toLowerCase());
                          const isPaidRow = paidVoted.has(pid) || paidVoted.has(pid.toLowerCase());
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                if (!user) {
                                  router.push(`/login?next=${encodeURIComponent(`/competitions/${id}#contestants-section`)}`);
                                  return;
                                }
                                doVote(pid);
                              }}
                              disabled={votingId === pid || (hasVotedRow && isPaidRow)}
                              title={
                                hasVotedRow && !isPaidRow
                                  ? "Click to remove your vote"
                                  : hasVotedRow
                                  ? "Vote recorded"
                                  : `Vote for ${r.name}`
                              }
                              aria-label={
                                hasVotedRow && !isPaidRow
                                  ? `Remove vote for ${r.name}`
                                  : `Vote for ${r.name}`
                              }
                              className={cn(
                                "group inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-bold transition-all shadow-xs cursor-pointer active:scale-95",
                                hasVotedRow && !isPaidRow
                                  ? "bg-[#ff6a2b]/20 border border-[#ff6a2b]/55 text-orange-700 dark:text-orange-300 hover:border-white/30 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black"
                                  : hasVotedRow
                                  ? "bg-[#ff6a2b]/20 border border-[#ff6a2b]/40 text-orange-700 dark:text-orange-300 cursor-default"
                                  : "border border-orange-500/55 bg-orange-500/10 text-orange-700 dark:text-orange-300 hover:bg-[#ff6a2b] hover:text-white"
                              )}
                            >
                              {votingId === pid ? (
                                <Loader2 className="size-3.5 animate-spin" aria-hidden />
                              ) : (
                                <Heart
                                  className={cn(
                                    "size-3.5 transition-colors",
                                    hasVotedRow
                                      ? "fill-[#ff6a2b] text-[#ff6a2b] group-hover:fill-none group-hover:text-current"
                                      : ""
                                  )}
                                  aria-hidden
                                />
                              )}
                              {hasVotedRow && !isPaidRow ? (
                                <>
                                  <span className="group-hover:hidden">Voted</span>
                                  <span className="hidden group-hover:inline">Unvote</span>
                                </>
                              ) : (
                                <span>{hasVotedRow ? "Voted" : "Vote"}</span>
                              )}
                            </button>
                          );
                        })()
                      )
                    ) : (
                      <span className="text-[11px] font-mono font-bold text-amber-800 dark:text-amber-400">
                        {r.final_score != null ? `${nf(r.final_score)} pts` : `${nf(r.audience_votes)} votes`}
                      </span>
                    )}
                  </div>
                );
              })}
              </div>

              {displayedRows.length > 12 && (
                <button
                  type="button"
                  onClick={() => setShowAllLeaderboard(!showAllLeaderboard)}
                  className="mt-2.5 w-full cursor-pointer rounded-xl border border-[var(--border)] bg-[var(--surface-2)] py-2 text-center text-xs font-bold text-[var(--fg)] hover:text-[var(--fg)] hover:bg-[var(--surface-3)] transition-all"
                >
                  {showAllLeaderboard
                    ? "Show Top 12 Contestants"
                    : `Show All Contestants (${displayedRows.length})`}
                </button>
              )}
            </div>
          )}
          {isParticipant && isVotingOpen && (
            <p className="mt-2.5 flex items-center gap-1.5 text-[11.5px] text-[var(--fg-subtle)]">
              <ShieldCheck className="size-3.5 text-[var(--accent)] shrink-0" />
              <span>You are an official competitor in this competition. Audience voting is restricted to fans and audience members only.</span>
            </p>
          )}
          {!user && rows.length > 0 && isVotingOpen && (
            <p className="mt-2.5 text-[12px] text-[var(--fg-subtle)]">
              <Link href="/login" className="font-semibold text-[var(--accent)] hover:underline">Sign in</Link> to vote for your favourite.
            </p>
          )}
        </Reveal>
        </div>
      </div>

      {/* ── Right: action card (appears first on mobile when registration/submission is open, sticky on desktop) ── */}
      {step !== "done" && (
        <div id="register-action" className={cn(prioritizeActionCard ? "order-1 lg:order-2" : "order-2", "scroll-mt-24 lg:sticky lg:top-28 lg:self-start")}>
          <div className="overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border)] bg-[var(--surface)] shadow-2xl" style={{ background: "var(--grad-surface), var(--surface)" }}>
            <div className="border-b border-[var(--border)] p-5">
              <p className="font-display text-lg font-bold">
                {step === "submit"
                  ? (awaitingArtEndForUpload
                      ? "Entry Upload Opens Soon"
                      : isEditingSubmission
                      ? "Replace / Edit Your Entry"
                      : "Submit Your Entry")
                  : effectiveComp.round_1_completed
                  ? "Stage 2 in Progress"
                  : !lifecycle.canRegister
                  ? (lifecycle.isLive ? "Competition Live" : "Registration Status")
                  : "Enter this competition"}
              </p>
              <p className="mt-1 text-[12.5px] text-[var(--fg-muted)]">
                {step === "submit"
                  ? (awaitingArtEndForUpload
                      ? ((comp as any).submission_blocked_reason || "Your spot is confirmed! Entry upload will unlock as configured by the organiser.")
                      : isEditingSubmission
                      ? (isVoteOnly
                          ? "Upload a new artwork image to replace your previous submission."
                          : "Upload a new file or link to replace your previous submission. Admin and Judges see the change automatically.")
                      : "You are enrolled. Upload your entry below.")
                  : effectiveComp.round_1_completed
                  ? "Round 1 auditions have ended. Registration is permanently closed."
                  : lifecycle.regMessage}
              </p>
            </div>

          <div className="p-5">
            {loading ? (
              <div className="skeleton h-28 w-full rounded-xl" />
            ) : !user ? (
              <>
                <p className="text-[13.5px] text-[var(--fg-muted)]">Sign in to register, submit your entry and vote.</p>
                <Link
                  href="/login"
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full py-3 text-[13.5px] font-bold text-[var(--on-accent)]"
                  style={{ background: "var(--grad-brand)" }}
                >
                  <LogIn className="size-4" aria-hidden /> Sign in to enter
                </Link>
              </>
            ) : checkingEnrollment ? (
              <div className="flex flex-col items-center justify-center py-8 text-center text-xs text-[var(--fg-muted)]">
                <Loader2 className="size-6 animate-spin text-[var(--accent)]" />
                <p className="mt-2.5">Checking enrollment status…</p>
              </div>
            ) : step === "register" ? (
              effectiveComp.round_1_completed ? (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-violet-500/40 bg-gradient-to-br from-violet-500/20 via-[var(--surface-2)] to-indigo-500/10 p-5 text-center">
                    <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl border border-violet-500/40 bg-violet-500/25 text-violet-700 dark:text-violet-300 shadow-lg">
                      <Trophy className="size-6 text-amber-700 dark:text-amber-300" />
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/25 border border-violet-400/40 px-3 py-0.5 text-[10px] font-black text-violet-800 dark:text-violet-200 uppercase tracking-wider">
                      Tournament Stage 2 (Knockout)
                    </span>
                    <h4 className="mt-2.5 font-display font-bold text-base text-[var(--fg)]">
                      Round 1 Completed — Registration Closed
                    </h4>
                    <p className="mt-1 text-xs text-[var(--fg-muted)] leading-relaxed">
                      Audition performances for Round 1 have concluded. New registrations are permanently closed. Follow the qualified finalists performing in Round {effectiveComp.current_round || 2}!
                    </p>
                    <a
                      href="#leaderboard-section"
                      className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-xs font-bold text-white bg-violet-600 hover:bg-violet-500 transition-colors shadow-md"
                    >
                      <Trophy className="size-3.5 text-amber-700 dark:text-amber-300" /> View Stage 2 Finalists &amp; Standings
                    </a>
                  </div>
                </div>
              ) : !lifecycle.canRegister ? (
                <div className="space-y-4">
                  {lifecycle.isLive ? (
                    <div className="rounded-2xl border border-rose-500/40 bg-gradient-to-br from-rose-500/15 via-[var(--surface-2)] to-[var(--surface-2)] p-4 text-center">
                      <div className="mx-auto mb-2.5 grid size-12 place-items-center rounded-2xl border border-rose-500/40 bg-rose-500/20 text-rose-600 dark:text-rose-400">
                        <Radio className="size-6 animate-pulse" />
                      </div>
                      <h4 className="font-display font-bold text-[15px] text-rose-800 dark:text-rose-200">Competition is LIVE NOW</h4>
                      <p className="mt-1 text-[12px] text-[var(--fg-muted)] leading-relaxed">
                        {comp.registration_deadline
                          ? `The registration window closed on ${formatEventDate(comp.registration_deadline)}.`
                          : "Registrations are closed."} Contestant auditions and judging are actively underway!
                      </p>
                      <a
                        href="#contestants-section"
                        className="mt-3.5 inline-flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 transition-colors shadow-md"
                      >
                        <Radio className="size-3.5 animate-pulse" /> Watch &amp; View Live Scores
                      </a>
                    </div>
                  ) : lifecycle.isRegClosed && !lifecycle.isEnded ? (
                    <div className="rounded-2xl border border-amber-500/35 bg-gradient-to-br from-amber-500/15 via-[var(--surface-2)] to-[var(--surface-2)] p-4 text-center">
                      <div className="mx-auto mb-2.5 grid size-12 place-items-center rounded-2xl border border-amber-500/40 bg-amber-500/20 text-amber-500">
                        <Clock className="size-6" />
                      </div>
                      <h4 className="font-display font-bold text-[15px] text-amber-900 dark:text-amber-200">Registration Has Closed</h4>
                      <p className="mt-1 text-[12px] text-[var(--fg)] leading-relaxed">
                        {comp.registration_deadline
                          ? `The registration window closed on ${formatEventDate(comp.registration_deadline)}.`
                          : "Registration for this competition is closed."}
                        {comp.start_date && (
                          <> The event begins on <strong className="text-[var(--fg)] font-bold">{formatEventDate(comp.start_date)}{comp.start_time || comp.time ? ` at ${comp.start_time || comp.time}` : ""}</strong>.</>
                        )}
                      </p>
                      <a
                        href="#contestants-section"
                        className="mt-3.5 inline-flex w-full items-center justify-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/20 py-2.5 text-xs font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-500/30 transition-colors"
                      >
                        View Contestant Roster
                      </a>
                    </div>
                  ) : lifecycle.isRegUpcoming ? (
                    <div className="rounded-2xl border border-sky-500/35 bg-gradient-to-br from-sky-500/15 via-[var(--surface-2)] to-[var(--surface-2)] p-4 text-center">
                      <div className="mx-auto mb-2.5 grid size-12 place-items-center rounded-2xl border border-sky-500/40 bg-sky-500/20 text-sky-500">
                        <Calendar className="size-6" />
                      </div>
                      <h4 className="font-display font-bold text-[15px] text-sky-900 dark:text-sky-200">Registration Opens Soon</h4>
                      <p className="mt-1 text-[12px] text-[var(--fg)] leading-relaxed">
                        Online registrations open on <strong className="text-[var(--fg)] font-bold">{comp.registration_start_date ? formatEventDate(comp.registration_start_date) : "the scheduled date"}</strong>. Stay tuned to submit your entry!
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-4 text-center">
                      <div className="mx-auto mb-2.5 grid size-12 place-items-center rounded-2xl bg-[var(--surface)] text-[var(--fg-muted)]">
                        <Trophy className="size-6" />
                      </div>
                      <h4 className="font-display font-bold text-[15px] text-[var(--fg)]">Competition Concluded</h4>
                      <p className="mt-1 text-[12px] text-[var(--fg-muted)] leading-relaxed">
                        This competition has concluded. New registrations are no longer accepted.
                      </p>
                      {isResultsPublished && (
                        <Link
                          href={`/leaderboard?competition=${id}`}
                          className="mt-3.5 inline-flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-xs font-bold text-[var(--on-accent)] shadow-md"
                          style={{ background: "var(--grad-brand)" }}
                        >
                          View Official Results
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {/* Category Division Selection */}
                  {availableCategories.length > 0 && (
                    <div className="mb-4">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--fg-subtle)] flex items-center gap-1.5">
                        <Trophy className="size-3.5 text-amber-700 dark:text-amber-400" />
                        Select Age Division / Category
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {availableCategories.map((cat: any) => {
                          const catName = cat.name || cat;
                          const isSelected = selectedCategory === catName;
                          const catRange = parseAgeRange(cat);
                          const catEl = checkEligibility(cat, participantDob);
                          const hasAgeLimit = catRange.minAge != null || catRange.maxAge != null;
                          const catPrice = cat?.price !== undefined && cat?.price !== null && !isNaN(Number(cat.price))
                            ? Number(cat.price)
                            : (comp.participation_fee ?? comp.fee ?? 0);
                          const isFree = catPrice === 0;

                          return (
                            <button
                              key={catName}
                              type="button"
                              onClick={() => {
                                setSelectedCategory(catName);
                                setMsg(null);
                              }}
                              className={cn(
                                "flex flex-col items-start rounded-xl border p-2.5 text-left transition-all relative overflow-hidden",
                                isSelected
                                  ? catEl.eligible || !hasAgeLimit
                                    ? "border-amber-400 bg-amber-500/15 ring-1 ring-amber-400 shadow-sm"
                                    : "border-rose-400 bg-rose-500/15 ring-1 ring-rose-400 shadow-sm"
                                  : "border-[var(--border)] bg-[var(--surface-2)]/60 hover:border-[var(--border-strong)]"
                              )}
                            >
                              <div className="flex w-full items-center justify-between">
                                <span className={cn(
                                  "text-xs font-bold",
                                  isSelected
                                    ? catEl.eligible || !hasAgeLimit ? "text-amber-900 dark:text-amber-300" : "text-rose-900 dark:text-rose-300"
                                    : "text-[var(--fg)]"
                                )}>
                                  {catName}
                                </span>
                                {isSelected && (
                                  <span className={cn(
                                    "size-2 rounded-full",
                                    catEl.eligible || !hasAgeLimit ? "bg-amber-400" : "bg-rose-400"
                                  )} />
                                )}
                              </div>
                              <div className="mt-1 flex w-full items-center justify-between gap-1">
                                <span className="text-[10.5px] text-[var(--fg-muted)] truncate">
                                  {catRange.label}
                                </span>
                                <span className={cn(
                                  "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-mono font-extrabold",
                                  isFree
                                    ? "bg-emerald-500/20 text-emerald-900 dark:text-emerald-400 border border-emerald-500/30"
                                    : isSelected
                                    ? "bg-amber-400 text-slate-950 shadow-xs font-black"
                                    : "bg-amber-500/20 text-amber-900 dark:text-amber-300 border border-amber-500/30"
                                )}>
                                  {isFree ? "FREE" : `₹${catPrice}`}
                                </span>
                              </div>
                              {hasAgeLimit ? (
                                participantDob ? (
                                  <span className={cn(
                                    "mt-1.5 rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wide",
                                    catEl.eligible
                                      ? "bg-emerald-500/20 text-emerald-900 dark:text-emerald-400 border border-emerald-500/30"
                                      : "bg-rose-500/20 text-rose-900 dark:text-rose-300 border border-rose-500/30"
                                  )}>
                                    {catEl.eligible ? "✓ Eligible" : `✕ Age ${catEl.age}`}
                                  </span>
                                ) : null
                              ) : (
                                <span className="mt-1.5 rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wide bg-sky-500/20 text-sky-900 dark:text-sky-300 border border-sky-500/30">
                                  ✓ Open Age
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Participant Date of Birth (when category has age requirements) */}
                  {selectedCatObj && (parseAgeRange(selectedCatObj).minAge != null || parseAgeRange(selectedCatObj).maxAge != null) && (
                    <div className={cn(
                      "mb-4 rounded-xl border p-3 transition-colors",
                      selectedCatEligibility.age >= 0
                        ? selectedCatEligibility.eligible
                          ? "border-emerald-500/35 bg-emerald-500/10"
                          : "border-rose-500/35 bg-rose-500/10"
                        : "border-amber-500/30 bg-amber-500/10"
                    )}>
                      <div className="flex items-center justify-between gap-1 text-[11.5px] font-semibold">
                        <span className="flex items-center gap-1.5 text-amber-800 dark:text-amber-200">
                          <Calendar className="size-3.5 text-amber-700 dark:text-amber-400" />
                          Participant Date of Birth
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[var(--surface)] text-[var(--fg)] border border-[var(--border)]">
                          Target: {parseAgeRange(selectedCatObj).label}
                        </span>
                      </div>
                      <input
                        type="date"
                        value={participantDob}
                        onChange={(e) => {
                          setParticipantDob(e.target.value);
                          setMsg(null);
                        }}
                        className="mt-2 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--fg)] outline-none focus:border-amber-400 font-mono"
                        placeholder="YYYY-MM-DD"
                      />

                      {/* Real-time age & eligibility feedback message */}
                      <div className="mt-2 text-[11px] leading-tight">
                        {selectedCatEligibility.age >= 0 ? (
                          selectedCatEligibility.eligible ? (
                            <p className="flex items-center gap-1 text-emerald-800 dark:text-emerald-300 font-bold">
                              <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                              Age verified ({selectedCatEligibility.age} yrs). Eligible for {selectedCategory} division!
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              <p className="flex items-start gap-1 text-rose-800 dark:text-rose-300 font-bold">
                                <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                                <span>
                                  <strong>Not Eligible:</strong> Participant's calculated age is <strong>{selectedCatEligibility.age} years</strong> (DOB: {participantDob}). {selectedCategory} strictly requires <strong>{parseAgeRange(selectedCatObj).label}</strong>.
                                </span>
                              </p>
                              {matchingCategory && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedCategory(matchingCategory.name || matchingCategory);
                                    setMsg(null);
                                  }}
                                  className="inline-flex items-center gap-1 text-[10.5px] font-bold text-amber-700 dark:text-amber-300 hover:text-amber-800 dark:hover:text-amber-200 underline cursor-pointer"
                                >
                                  👉 Click here to switch to {matchingCategory.name || matchingCategory} division ({parseAgeRange(matchingCategory).label})
                                </button>
                              )}
                            </div>
                          )
                        ) : (
                          <p className="text-[10.5px] text-[var(--fg-muted)]">
                            Required for age eligibility check in {selectedCategory}.
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {activeCategoryFee > 0 ? (
                    <div className="mb-4 space-y-3">
                      <div className="flex items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/90 px-4 py-3.5 shadow-sm">
                        <div className="flex items-center gap-2">
                          <Ticket className="size-4.5 text-amber-700 dark:text-amber-400" />
                          <div>
                            <span className="text-xs sm:text-[13px] font-bold uppercase tracking-wider text-[var(--fg)]">
                              Entry Fee
                            </span>
                            {selectedCategory && (
                              <span className="ml-2 inline-flex items-center rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-900 dark:text-amber-300 border border-amber-500/30">
                                {selectedCategory}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="font-sans text-xl sm:text-2xl font-black tracking-tight text-amber-800 dark:text-amber-400">
                          {formatINR(activeCategoryFee)}
                        </span>
                      </div>

                      {/* Payment Mode Selector: Online vs Cash */}
                      <div>
                        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--fg-subtle)]">
                          Select Payment Mode
                        </p>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          {/* Option 1: Online Mode */}
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => setPaymentMode("ONLINE")}
                            className={cn(
                              "relative flex cursor-pointer flex-col justify-between rounded-2xl border p-3.5 transition-all select-none",
                              paymentMode === "ONLINE"
                                ? "border-[var(--accent)] bg-[var(--accent)]/10 ring-1 ring-[var(--accent)]"
                                : "border-[var(--border)] bg-[var(--surface-2)]/60 hover:border-[var(--border-strong)]"
                            )}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2.5">
                                <div
                                  className={cn(
                                    "flex size-8 items-center justify-center rounded-xl transition-colors",
                                    paymentMode === "ONLINE"
                                      ? "bg-[var(--accent)] text-black"
                                      : "bg-[var(--surface)] text-[var(--fg-muted)]"
                                  )}
                                >
                                  <CreditCard className="size-4" />
                                </div>
                                <div>
                                  <p className="text-[13px] font-bold text-[var(--fg)] leading-none">Online</p>
                                  <span className="text-[10px] text-[var(--fg-muted)]">UPI / Cards</span>
                                </div>
                              </div>
                              <span
                                className={cn(
                                  "flex size-4 items-center justify-center rounded-full border transition-colors",
                                  paymentMode === "ONLINE"
                                    ? "border-[var(--accent)] bg-[var(--accent)]"
                                    : "border-[var(--border-strong)] bg-transparent"
                                  )}
                              >
                                {paymentMode === "ONLINE" && <span className="size-1.5 rounded-full bg-black" />}
                              </span>
                            </div>
                            <div className="mt-2.5 flex items-center justify-between border-t border-[var(--border)]/60 pt-2">
                              <span className="text-[10px] text-[var(--fg-subtle)]">Instant Entry</span>
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-600 dark:text-emerald-400">
                                <Zap className="size-2.5" /> Instant
                              </span>
                            </div>
                          </div>

                          {/* Option 2: Cash on Spot Mode */}
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => setPaymentMode("CASH")}
                            className={cn(
                              "relative flex cursor-pointer flex-col justify-between rounded-2xl border p-3.5 transition-all select-none",
                              paymentMode === "CASH"
                                ? "border-[var(--accent)] bg-[var(--accent)]/10 ring-1 ring-[var(--accent)]"
                                : "border-[var(--border)] bg-[var(--surface-2)]/60 hover:border-[var(--border-strong)]"
                            )}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2.5">
                                <div
                                  className={cn(
                                    "flex size-8 items-center justify-center rounded-xl transition-colors",
                                    paymentMode === "CASH"
                                      ? "bg-[var(--accent)] text-black"
                                      : "bg-[var(--surface)] text-[var(--fg-muted)]"
                                  )}
                                >
                                  <Banknote className="size-4" />
                                </div>
                                <div>
                                  <p className="text-[13px] font-bold text-[var(--fg)] leading-none">Cash on Spot</p>
                                  <span className="text-[10px] text-[var(--fg-muted)]">Pay at Venue</span>
                                </div>
                              </div>
                              <span
                                className={cn(
                                  "flex size-4 items-center justify-center rounded-full border transition-colors",
                                  paymentMode === "CASH"
                                    ? "border-[var(--accent)] bg-[var(--accent)]"
                                    : "border-[var(--border-strong)] bg-transparent"
                                )}
                              >
                                {paymentMode === "CASH" && <span className="size-1.5 rounded-full bg-black" />}
                              </span>
                            </div>
                            <div className="mt-2.5 flex items-center justify-between border-t border-[var(--border)]/60 pt-2">
                              <span className="text-[10px] text-[var(--fg-subtle)]">Gate Counter</span>
                              <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-700 dark:text-amber-400">
                                <Clock className="size-2.5" /> Venue
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {paymentMode === "CASH" && (
                        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11.5px] text-amber-700 dark:text-amber-300">
                          <p className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-200">
                            <Banknote className="size-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                            Cash on Spot (Venue Payment)
                          </p>
                          <p className="mt-1 text-[11px] text-amber-800/90 dark:text-amber-200/90 leading-relaxed">
                            Your participation slot is reserved immediately. You can upload your audition entry now and deposit {formatINR(activeCategoryFee)} cash at the venue counter on event day.
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="mb-4 flex items-center justify-between rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3.5 shadow-sm">
                      <div className="flex items-center gap-2">
                        <Sparkles className="size-4.5 text-emerald-600 dark:text-emerald-400" />
                        <div>
                          <span className="text-xs sm:text-[13px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                            Free Registration
                          </span>
                          {selectedCategory && (
                            <span className="ml-2 inline-flex items-center rounded-md bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                              {selectedCategory}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="rounded-full bg-emerald-400 px-3 py-1 text-xs font-black text-black">
                        100% FREE
                      </span>
                    </div>
                  )}

                  <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-[var(--fg-muted)]">
                    <input
                      type="checkbox"
                      checked={rulesAccepted}
                      onChange={(e) => setRulesAccepted(e.target.checked)}
                      className="mt-0.5 size-4 accent-[var(--accent)]"
                    />
                    <span>I have read and accept the competition rules and eligibility criteria.</span>
                  </label>

                  {/* Immediate in-card notification message */}
                  {msg && step === "register" && (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`mt-3 flex items-start gap-2 rounded-xl p-3 text-[12px] leading-relaxed ${
                        msg.tone === "ok"
                          ? "border border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "border border-rose-500/30 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {msg.tone === "ok" ? (
                        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <AlertCircle className="mt-0.5 size-4 shrink-0 text-rose-600 dark:text-rose-400" />
                      )}
                      <div>{msg.text}</div>
                    </motion.div>
                  )}

                  <button
                    onClick={doRegister}
                    disabled={busy || !open || !selectedCatEligibility.eligible}
                    className={cn(
                      "mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full py-3 text-[13.5px] font-bold transition-all shadow-md",
                      !selectedCatEligibility.eligible
                        ? "bg-rose-950/40 border border-rose-500/40 text-rose-700 dark:text-rose-300 cursor-not-allowed opacity-85"
                        : "text-[var(--on-accent)] cursor-pointer disabled:opacity-50"
                    )}
                    style={selectedCatEligibility.eligible ? { background: "var(--grad-brand)" } : undefined}
                  >
                    {busy ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                    ) : !selectedCatEligibility.eligible ? (
                      <AlertCircle className="size-4 text-rose-600 dark:text-rose-400" aria-hidden />
                    ) : (
                      <ShieldCheck className="size-4" aria-hidden />
                    )}
                    {!selectedCatEligibility.eligible
                      ? selectedCatEligibility.age >= 0
                        ? `Ineligible for ${selectedCategory} (Age: ${selectedCatEligibility.age} yrs)`
                        : `Enter Birthdate for ${selectedCategory}`
                      : activeCategoryFee > 0
                        ? paymentMode === "CASH"
                          ? `Confirm Entry & Pay ${formatINR(activeCategoryFee)} Cash at Venue`
                          : `Pay ${formatINR(activeCategoryFee)} Online & Register`
                        : `Confirm Free Registration in ${selectedCategory || "Competition"}`}
                  </button>
                </>
              )
            ) : step === "submit" ? (
              <>
                <div className="mb-4 flex flex-col gap-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-700 dark:text-emerald-300">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-200">
                      <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" /> You Are Registered &amp; Confirmed
                    </span>
                  </div>
                  {enrollmentInfo?.reference && (
                    <RegistrationPassHighlight reference={enrollmentInfo.reference} compact />
                  )}
                  {enrollmentInfo?.cash_payment && (
                    <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/15 px-2.5 py-1 text-[11px] text-amber-700 dark:text-amber-300">
                      <span className="flex items-center gap-1 font-medium">
                        <Banknote className="size-3.5 text-amber-700 dark:text-amber-400" /> Mode: Cash on Spot
                      </span>
                      <span className="font-semibold text-amber-700 dark:text-amber-300">
                        ₹{comp.participation_fee || comp.fee} Pending at Venue
                      </span>
                    </div>
                  )}
                </div>
                {awaitingArtEndForUpload ? (
                  <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 text-center">
                    <div className="mx-auto mb-2.5 grid size-12 place-items-center rounded-2xl border border-amber-500/40 bg-amber-500/20 text-amber-500">
                      <Clock className="size-6" />
                    </div>
                    <h4 className="font-display text-[15px] font-bold text-amber-900 dark:text-amber-200">
                      Entry Upload Not Open Yet
                    </h4>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--fg-muted)]">
                      {(comp as any).submission_blocked_reason ||
                        `Your spot is confirmed! Entry upload will unlock${comp.end_date ? ` after ${formatEventDate(comp.end_date)}` : " once enabled by the organiser"}.`}
                    </p>
                  </div>
                ) : Number(enrollmentInfo?.current_round ?? 1) > 1 && enrollmentInfo?.is_qualified_for_current_round === false ? (
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)] p-5 text-center">
                    <h4 className="font-display text-[15px] font-bold text-[var(--fg)]">
                      Not Qualified for Round {enrollmentInfo?.current_round}
                    </h4>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--fg-muted)]">
                      Thank you for participating in the earlier round. Only contestants who qualified for Round {enrollmentInfo?.current_round} can upload new entries now.
                    </p>
                  </div>
                ) : (
                  <>
                {Number(enrollmentInfo?.current_round ?? 1) > 1 && enrollmentInfo?.is_qualified_for_current_round !== false && (
                  <div className="mb-3 rounded-xl border border-[#ff6a2b]/45 bg-[#ff6a2b]/10 px-3.5 py-2.5 text-xs text-[var(--fg)]">
                    <p className="font-bold text-[#ff6a2b]">
                      Round {enrollmentInfo?.current_round} Qualifier{enrollmentInfo?.current_round_name ? ` — ${enrollmentInfo.current_round_name}` : ""}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--fg-muted)]">
                      Upload a fresh entry for Round {enrollmentInfo?.current_round}. Your previous round submission stays safely archived in the Round {Number(enrollmentInfo?.current_round ?? 2) - 1} tab.
                    </p>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <p className="text-[13px] font-semibold">
                    {isEditingSubmission ? "Choose new file / link to replace" : "Submit your entry"}
                  </p>
                  <span className="text-[11px] text-[var(--fg-subtle)]">
                    {fields.length === 1 ? "Required entry" : `${fields.length} items`}
                  </span>
                </div>
                {isEditingSubmission && (enrollmentInfo?.audio_url || enrollmentInfo?.video_url || enrollmentInfo?.submission_url) && (
                  <div className="mt-2.5 rounded-xl border border-violet-500/30 bg-violet-500/10 p-3 text-xs">
                    <p className="font-semibold text-violet-800 dark:text-violet-200 mb-1.5 flex items-center gap-1.5">
                      <Sparkles className="size-3.5 text-violet-700 dark:text-violet-300" /> Currently Submitted Entry
                    </p>
                    {enrollmentInfo.video_url ? (
                      <video controls playsInline src={getPlayableVideoUrl(enrollmentInfo.video_url)} className="w-full max-h-40 rounded-lg bg-black" />
                    ) : enrollmentInfo.audio_url ? (
                      <audio controls src={enrollmentInfo.audio_url} className="w-full h-8" />
                    ) : (
                      <a
                        href={enrollmentInfo.submission_url || "#"}
                        target="_blank"
                        rel="noreferrer"
                        className="text-sky-700 dark:text-sky-300 hover:underline truncate block"
                      >
                        {enrollmentInfo.submission_url}
                      </a>
                    )}
                  </div>
                )}

                {/* Optional Entry Title & Description */}
                <div className="mt-3 flex flex-col gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--fg-muted)] mb-1">
                      Title / Artwork Name <span className="font-normal text-[var(--fg-subtle)]">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      value={submissionTitle}
                      onChange={(e) => setSubmissionTitle(e.target.value)}
                      placeholder="e.g. Sunset Canvas or Classical Fusion"
                      maxLength={120}
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[12px] text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--accent)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--fg-muted)] mb-1">
                      Description / Story <span className="font-normal text-[var(--fg-subtle)]">(Optional)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={submissionDescription}
                      onChange={(e) => setSubmissionDescription(e.target.value)}
                      placeholder="Short note about your artwork or performance…"
                      maxLength={500}
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[12px] text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--accent)] focus:outline-none resize-none"
                    />
                  </div>
                </div>

                <div className="mt-3 flex flex-col gap-3.5">
                  {fields.map((f) => {
                    const kind = classifySubmissionField(f, comp);
                    const displayName = f.label || f.name.replace(/video,\s*audio/gi, "Video/Audio");
                    const isHybridSwitch = kind === "dual_av" || kind === "video_hybrid";
                    const mode =
                      entryModes[f.name] ||
                      (kind === "audio" || kind === "document" || kind === "image" || kind === "video_upload" || kind === "video_hybrid"
                        ? "file"
                        : "link");
                    const selectedFile = files[f.name];
                    const enteredLink = (links[f.name] || "").trim();

                    const isYoutube = /^(https?:\/\/)?(www\.|m\.|music\.)?(youtube\.com|youtu\.be)/i.test(enteredLink);
                    const isDrive = /^(https?:\/\/)?(drive\.google\.com|docs\.google\.com)/i.test(enteredLink);
                    const isValidUrl = /^https?:\/\//i.test(enteredLink);
                    const showLinkInput = kind === "link" || (isHybridSwitch && mode === "link");
                    const showImageUploader = kind === "image";
                    const showVideoUploader = kind === "video_upload" || (kind === "video_hybrid" && mode === "file");
                    const showAudioUploader = kind === "audio" || (kind === "dual_av" && mode === "file");

                    return (
                      <div key={f.name} className="flex flex-col gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-3.5 transition-all">
                        {/* Field Header */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12.5px] font-semibold text-[var(--fg)] flex items-center gap-1.5">
                            {showLinkInput ? (
                              <Link2 className="size-3.5 text-sky-600 dark:text-sky-400" />
                            ) : showImageUploader ? (
                              <ImageIcon className="size-3.5 text-pink-500" />
                            ) : showVideoUploader ? (
                              <Film className="size-3.5 text-rose-500" />
                            ) : showAudioUploader ? (
                              <Music className="size-3.5 text-violet-600 dark:text-violet-400" />
                            ) : (
                              <FileUp className="size-3.5 text-amber-700 dark:text-amber-400" />
                            )}
                            {displayName}
                            {f.required !== false && <span className="text-[var(--accent)] font-bold">*</span>}
                          </span>

                          {isHybridSwitch ? (
                            <div className="flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 text-[11px]">
                              <button
                                type="button"
                                onClick={() => setEntryModes((s) => ({ ...s, [f.name]: "file" }))}
                                className={`flex items-center gap-1 rounded-md px-2 py-0.5 transition-colors ${
                                  mode === "file"
                                    ? "bg-[var(--accent)] font-semibold text-[var(--on-accent)]"
                                    : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                                }`}
                              >
                                {kind === "video_hybrid" ? <Film className="size-3" /> : <Music className="size-3" />}
                                {kind === "video_hybrid" ? "Video File" : "Audio / Music"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEntryModes((s) => ({ ...s, [f.name]: "link" }))}
                                className={`flex items-center gap-1 rounded-md px-2 py-0.5 transition-colors ${
                                  mode === "link"
                                    ? "bg-[var(--accent)] font-semibold text-[var(--on-accent)]"
                                    : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                                }`}
                              >
                                <Link2 className="size-3" /> Link
                              </button>
                            </div>
                          ) : (
                            <span className={cn(
                              "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                              showLinkInput
                                ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                                : showImageUploader
                                ? "bg-pink-500/15 text-pink-700 dark:text-pink-300"
                                : showVideoUploader
                                ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                : showAudioUploader
                                ? "bg-violet-500/15 text-violet-700 dark:text-violet-300"
                                : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            )}>
                              {showLinkInput
                                ? "Drive / YouTube Link"
                                : showImageUploader
                                ? "Artwork / Image"
                                : showVideoUploader
                                ? "Video File"
                                : showAudioUploader
                                ? "Audio / Music Track"
                                : "File Upload"}
                            </span>
                          )}
                        </div>

                        {f.description && (
                          <p className="text-[11px] text-[var(--fg-muted)] leading-relaxed">{f.description}</p>
                        )}

                        {/* Field Input: Link Mode */}
                        {showLinkInput ? (
                          <div className="flex flex-col gap-1.5">
                            <div className="relative">
                              <Link2 className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[var(--fg-subtle)]" />
                              <input
                                type="url"
                                value={enteredLink}
                                onChange={(e) => setLinks((s) => ({ ...s, [f.name]: e.target.value }))}
                                placeholder="Paste Google Drive link or YouTube URL…"
                                className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-9 text-[12px] text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--accent)] focus:outline-none transition-colors"
                              />
                              {enteredLink && (
                                <button
                                  type="button"
                                  onClick={() => setLinks((s) => ({ ...s, [f.name]: "" }))}
                                  className="absolute right-2 top-1/2 -translate-y-1/2 grid size-6 place-items-center rounded-md text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--danger)]"
                                  title="Clear link"
                                >
                                  <X className="size-3" />
                                </button>
                              )}
                            </div>

                            <div className="flex items-center justify-between text-[11px] px-1">
                              {isDrive ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-sky-600 dark:text-sky-400">
                                  <HardDrive className="size-3" /> Google Drive Link Detected
                                </span>
                              ) : isYoutube ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                                  <Youtube className="size-3" /> YouTube Video Detected
                                </span>
                              ) : isValidUrl ? (
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                                  <CheckCircle2 className="size-3" /> Web Link Verified
                                </span>
                              ) : (
                                <span className="text-[10.5px] text-[var(--fg-subtle)]">
                                  Supports public Google Drive or YouTube links
                                </span>
                              )}
                            </div>
                          </div>
                        ) : showImageUploader ? (
                          /* Field Input: Artwork / Image Uploader with Drag & Drop + Live Preview */
                          <div>
                            {selectedFile ? (
                              <div className="rounded-xl border border-pink-500/35 bg-[var(--surface)] p-2.5 text-[12px]">
                                <div className="flex items-center justify-between mb-2">
                                  <div className="flex min-w-0 items-center gap-2 mr-2">
                                    <div className="grid size-7 place-items-center rounded bg-pink-500/20 text-pink-500 shrink-0">
                                      <ImageIcon className="size-3.5" />
                                    </div>
                                    <div className="min-w-0 truncate">
                                      <p className="truncate font-medium text-[var(--fg)]">{selectedFile.name}</p>
                                      <p className="text-[10px] text-[var(--fg-subtle)]">
                                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB · Artwork File Ready
                                      </p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setFiles((s) => ({ ...s, [f.name]: null }))}
                                    aria-label="Remove artwork image"
                                    className="grid size-6 place-items-center rounded-md text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--danger)]"
                                  >
                                    <X className="size-3.5" />
                                  </button>
                                </div>
                                {selectedFile.size > 50 * 1024 * 1024 && (
                                  <p className="mb-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[10.5px] text-rose-700 dark:text-rose-300">
                                    File exceeds the 50 MB limit. Please compress or export a smaller file before submitting.
                                  </p>
                                )}
                                {BROWSER_PREVIEW_IMAGE_EXT_RE.test(selectedFile.name) ? (
                                  <img
                                    src={URL.createObjectURL(selectedFile)}
                                    alt="Artwork preview"
                                    className="max-h-48 w-full rounded-lg border border-[var(--border)] bg-black/80 object-contain"
                                  />
                                ) : (
                                  <div className="flex flex-col items-center justify-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/70 px-3 py-5 text-center">
                                    <span className="rounded-md bg-pink-500/20 px-2 py-0.5 text-[10px] font-black uppercase text-pink-500">
                                      {(selectedFile.name.split(".").pop() || "ART").toUpperCase()}
                                    </span>
                                    <p className="text-[11px] font-semibold text-[var(--fg)]">Ready to upload</p>
                                    <p className="text-[10px] text-[var(--fg-subtle)]">
                                      Phone/RAW/design files are automatically converted or safely preserved for viewing &amp; voting.
                                    </p>
                                  </div>
                                )}
                              </div>
                            ) : (
                              <label
                                onDragOver={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  e.currentTarget.setAttribute("data-dragging", "true");
                                }}
                                onDragLeave={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  e.currentTarget.removeAttribute("data-dragging");
                                }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  e.currentTarget.removeAttribute("data-dragging");
                                  const fl = e.dataTransfer?.files?.[0] || null;
                                  if (fl) setFiles((s) => ({ ...s, [f.name]: fl }));
                                }}
                                className="group flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-pink-500/35 bg-[var(--surface)] px-3.5 py-4 text-[12px] text-[var(--fg-muted)] transition-colors hover:border-pink-400 hover:text-[var(--fg)] data-[dragging=true]:border-pink-400 data-[dragging=true]:bg-pink-500/15 data-[dragging=true]:text-[var(--fg)]"
                              >
                                <ImageIcon className="size-5 shrink-0 text-pink-500" />
                                <span className="font-medium text-center">Drag &amp; Drop Artwork / Photo or Click to Upload</span>
                                <span className="text-center text-[10.5px] text-[var(--fg-subtle)]">
                                  All phone, WhatsApp, RAW &amp; art formats: JPG, PNG, WEBP, AVIF, GIF, HEIC, HEIF, DNG, CR2/CR3/NEF/NRW/ARW/SRF/SR2/RAF/ORF/RW2/PEF, SVG, AI, EPS, PDF, FIG, PSD, PSB, XCF, KRA, AFPHOTO, AFDESIGN, TIFF, BMP, ICO, ICNS, TGA, EXR, HDR, JXL, WBMP (up to 50 MB)
                                </span>
                                <input
                                  type="file"
                                  accept={IMAGE_UPLOAD_ACCEPT}
                                  className="hidden"
                                  onChange={(e) => {
                                    const fl = e.target.files?.[0] || null;
                                    setFiles((s) => ({ ...s, [f.name]: fl }));
                                  }}
                                />
                              </label>
                            )}
                          </div>
                        ) : showVideoUploader ? (
                          /* Field Input: Direct Video File Uploader */
                          <div>
                            {selectedFile ? (
                              <div className="rounded-xl border border-rose-500/35 bg-[var(--surface)] p-2.5 text-[12px]">
                                <div className="flex items-center justify-between">
                                  <div className="flex min-w-0 items-center gap-2 mr-2">
                                    <div className="grid size-7 place-items-center rounded bg-rose-500/20 text-rose-500 shrink-0">
                                      <Film className="size-3.5" />
                                    </div>
                                    <div className="min-w-0 truncate">
                                      <p className="truncate font-medium text-[var(--fg)]">{selectedFile.name}</p>
                                      <p className="text-[10px] text-[var(--fg-subtle)]">
                                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB · Direct Video Upload
                                      </p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setFiles((s) => ({ ...s, [f.name]: null }))}
                                    aria-label="Remove video file"
                                    className="grid size-6 place-items-center rounded-md text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--danger)]"
                                  >
                                    <X className="size-3.5" />
                                  </button>
                                </div>
                                {selectedFile.size > 95 * 1024 * 1024 && (
                                  <p className="mt-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[10.5px] text-rose-700 dark:text-rose-300">
                                    File exceeds the 95 MB limit and will be rejected. Please compress below 95 MB before submitting.
                                  </p>
                                )}
                                <video
                                  controls
                                  playsInline
                                  src={URL.createObjectURL(selectedFile)}
                                  className="mt-2 max-h-44 w-full rounded-lg bg-black"
                                />
                              </div>
                            ) : (
                              <label className="group flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-rose-500/35 bg-[var(--surface)] px-3.5 py-4 text-[12px] text-[var(--fg-muted)] transition-colors hover:border-rose-400 hover:text-[var(--fg)]">
                                <Film className="size-5 shrink-0 text-rose-500" />
                                <span className="font-medium text-center">Choose Video File (.mp4, .mov, .avi, .mkv, .webm…)</span>
                                <span className="text-[10.5px] text-[var(--fg-subtle)]">MP4, MOV, AVI, MKV, WEBM, WMV, FLV, RMVB, MXF (max 95 MB)</span>
                                <input
                                  type="file"
                                  accept="video/*,.mp4,.mov,.avi,.mkv,.webm,.m4v,.mpeg,.mpg,.3gp,.flv,.wmv,.ogv,.rmvb,.rm,.asf,.divx,.f4v,.mxf"
                                  className="hidden"
                                  onChange={(e) => {
                                    const fl = e.target.files?.[0] || null;
                                    setFiles((s) => ({ ...s, [f.name]: fl }));
                                  }}
                                />
                              </label>
                            )}
                          </div>
                        ) : showAudioUploader ? (
                          /* Field Input: Dedicated Audio MP3 Uploader */
                          <div>
                            {selectedFile ? (
                              <div className="rounded-xl border border-violet-500/30 bg-[var(--surface)] p-2.5 text-[12px]">
                                <div className="flex items-center justify-between">
                                  <div className="flex min-w-0 items-center gap-2 mr-2">
                                    <div className="grid size-7 place-items-center rounded bg-violet-500/20 text-violet-600 dark:text-violet-400 shrink-0">
                                      <Music className="size-3.5" />
                                    </div>
                                    <div className="min-w-0 truncate">
                                      <p className="truncate font-medium text-[var(--fg)]">{selectedFile.name}</p>
                                      <p className="text-[10px] text-[var(--fg-subtle)]">
                                        {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB · Audio Track (Auto-optimized for stage playback)
                                      </p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setFiles((s) => ({ ...s, [f.name]: null }))}
                                    aria-label="Remove audio file"
                                    className="grid size-6 place-items-center rounded-md text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--danger)]"
                                  >
                                    <X className="size-3.5" />
                                  </button>
                                </div>
                                <audio controls src={URL.createObjectURL(selectedFile)} className="w-full mt-2 h-7" />
                              </div>
                            ) : (
                              <label className="group flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-violet-500/30 bg-[var(--surface)] px-3.5 py-3 text-[12px] text-[var(--fg-muted)] transition-colors hover:border-violet-400 hover:text-[var(--fg)]">
                                <Music className="size-4 shrink-0 text-violet-600 dark:text-violet-400" />
                                <span className="truncate">Choose music / audio file (MP3, WAV, M4A, WhatsApp Audio)…</span>
                                <input
                                  type="file"
                                  className="hidden"
                                  onChange={(e) => {
                                    const fl = e.target.files?.[0] || null;
                                    setFiles((s) => ({ ...s, [f.name]: fl }));
                                  }}
                                />
                              </label>
                            )}
                            <p className="mt-1 text-[10px] text-[var(--fg-subtle)] px-1">
                              Supports music, WhatsApp audio &amp; video files (.mp3, .m4a, .opus, .mpeg, .mp4, .mov — auto-converts to MP3 audio).
                            </p>
                          </div>
                        ) : (
                          /* Field Input: Dedicated Document / Image Uploader */
                          <div>
                            {selectedFile ? (
                              <div className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-[var(--surface)] px-3 py-2 text-[12px]">
                                <div className="flex min-w-0 flex-1 items-center gap-2 mr-2">
                                  <FileUp className="size-4 text-amber-700 dark:text-amber-400 shrink-0" />
                                  <div className="min-w-0 truncate">
                                    <p className="truncate font-medium">{selectedFile.name}</p>
                                    <p className="text-[10px] text-[var(--fg-subtle)]">
                                      {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                                    </p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setFiles((s) => ({ ...s, [f.name]: null }))}
                                  className="grid size-6 place-items-center rounded-md text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--danger)]"
                                >
                                  <X className="size-3.5" />
                                </button>
                              </div>
                            ) : (
                              <label className="group flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-amber-500/30 bg-[var(--surface)] px-3.5 py-3 text-[12px] text-[var(--fg-muted)] transition-colors hover:border-amber-400 hover:text-[var(--fg)]">
                                <FileUp className="size-4 text-amber-700 dark:text-amber-400 shrink-0" />
                                <span>
                                  {comp.allow_video_upload || comp.submission_formats?.includes("VIDEO_UPLOAD")
                                    ? "Choose photos, videos, or document (PNG, JPG, MP4, MOV, PDF, ZIP)…"
                                    : "Choose document or photos (PDF, PNG, JPG, ZIP)…"}
                                </span>
                                <input
                                  type="file"
                                  accept={
                                    comp.allow_video_upload || comp.submission_formats?.includes("VIDEO_UPLOAD")
                                      ? "image/*,video/*,.pdf,.docx,.zip,.mp4,.mov,.avi,.mkv,.webm,.3gp,.rmvb"
                                      : "image/*,.pdf,.docx,.zip"
                                  }
                                  className="hidden"
                                  onChange={(e) => {
                                    const fl = e.target.files?.[0] || null;
                                    setFiles((s) => ({ ...s, [f.name]: fl }));
                                  }}
                                />
                              </label>
                            )}
                            <p className="mt-1 text-[10px] text-[var(--fg-subtle)] px-1">
                              {comp.allow_video_upload || comp.submission_formats?.includes("VIDEO_UPLOAD")
                                ? "Accepts images, videos (MP4/MOV/AVI/MKV/WEBM/3GP), PDF documents, or ZIP archives."
                                : "Accepts PDF documents, images (JPG/PNG/WEBP), or ZIP archives."}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className={cn("mt-4 flex gap-2", isEditingSubmission ? "flex-col sm:flex-row" : "")}>
                  {isEditingSubmission && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setIsEditingSubmission(false);
                        setFiles({});
                        setStep("done");
                        revealRegisterPanel();
                        setMsg(null);
                      }}
                      className="inline-flex flex-1 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] py-3 text-[13px] font-bold text-[var(--fg)] hover:bg-[var(--border)] transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    onClick={doSubmit}
                    disabled={busy}
                    className="inline-flex w-full flex-1 items-center justify-center gap-2 rounded-full py-3 text-[13.5px] font-bold text-[var(--on-accent)] transition-opacity disabled:opacity-50 cursor-pointer"
                    style={{ background: "var(--grad-brand)" }}
                  >
                    {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Upload className="size-4" aria-hidden />}
                    {isEditingSubmission ? "Save & Replace Entry" : "Submit entry"}
                  </button>
                </div>
                  </>
                )}
              </>
            ) : (
              /* Step === "done": Enrolled & Entry Submitted Overview */
              <div className="flex flex-col gap-4 text-xs">
                <div className="flex items-center gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="size-8 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <p className="font-display text-sm font-bold text-emerald-800 dark:text-emerald-200">You Are Registered &amp; Confirmed</p>
                    <p className="text-[11px] text-emerald-700/85 dark:text-emerald-300/85">
                      Your registration and audition entry are securely stored. Keep your confirmation number handy for venue check-in.
                    </p>
                  </div>
                </div>

                {enrollmentInfo?.reference && (
                  <RegistrationPassHighlight reference={enrollmentInfo.reference} compact />
                )}

                <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3.5 text-[11.5px]">
                  {enrollmentInfo?.cash_payment && (
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--fg-subtle)]">Payment Mode</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                        <Banknote className="size-3.5 text-amber-700 dark:text-amber-400" />
                        Cash on Spot (₹{comp.participation_fee || comp.fee} at Venue)
                      </span>
                    </div>
                  )}
                  {enrollmentInfo?.submitted_at && (
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--fg-subtle)]">Submitted</span>
                      <span className="text-[var(--fg)]">{formatEventDate(enrollmentInfo.submitted_at)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--fg-subtle)]">Status</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {isResultsPublished ? "Completed & Judged" : "Under Review"}
                    </span>
                  </div>
                  {enrollmentInfo?.rank && (
                    <div className="flex items-center justify-between border-t border-[var(--border)] pt-2">
                      <span className="text-[var(--fg-subtle)]">Official Rank</span>
                      <span className="font-display font-bold text-[var(--accent)]">
                        Rank #{enrollmentInfo.rank}
                      </span>
                    </div>
                  )}
                </div>

                {/* CTAs */}
                <div className="flex flex-col gap-2 pt-2">
                  {isResultsPublished && (
                    <Link
                      href={`/leaderboard?competition=${id}`}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-xs font-bold text-[var(--on-accent)] transition-transform active:scale-95"
                      style={{ background: "var(--grad-brand)" }}
                    >
                      <Trophy className="size-3.5" /> View Official Leaderboard
                    </Link>
                  )}

                  {userCert && (
                    <button
                      onClick={handleDownloadCert}
                      disabled={downloadingCert}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-yellow-500/40 bg-yellow-500/10 py-2.5 text-xs font-bold text-yellow-700 dark:text-yellow-300 transition-colors hover:bg-yellow-500/20"
                    >
                      {downloadingCert ? <Loader2 className="size-3.5 animate-spin" /> : <Award className="size-3.5" />}
                      Download Official Certificate
                    </button>
                  )}

                  <Link
                    href={`/leaderboard?competition=${id}`}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-[var(--border)] py-2.5 text-xs font-semibold hover:border-[var(--border-strong)] transition-colors"
                  >
                    <Trophy className="size-3.5 text-[var(--accent)]" /> View Competition Leaderboard
                  </Link>

                  <button
                    type="button"
                    onClick={() => setShareOpen(true)}
                    className="cursor-pointer inline-flex w-full items-center justify-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 py-2.5 text-xs font-bold text-amber-800 dark:text-amber-200 hover:text-[var(--fg)] transition-all shadow-sm active:scale-95 group"
                  >
                    <Share2 className="size-3.5 text-amber-700 dark:text-amber-400 group-hover:scale-110 transition-transform" />
                    <span>Share Competition</span>
                  </button>
                </div>
              </div>
            )}

            {msg && (
              <motion.p
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className={`mt-4 flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-[12.5px] ${
                  msg.tone === "ok" ? "text-[var(--success)]" : "text-[var(--danger)]"
                }`}
                style={{
                  background:
                    msg.tone === "ok"
                      ? "color-mix(in srgb, var(--success) 12%, transparent)"
                      : "color-mix(in srgb, var(--danger) 12%, transparent)",
                }}
              >
                {msg.tone === "ok" ? (
                  <CheckCircle2 className="mt-px size-4 shrink-0" aria-hidden />
                ) : (
                  <AlertCircle className="mt-px size-4 shrink-0" aria-hidden />
                )}
                {msg.text}
              </motion.p>
            )}
          </div>
        </div>
      </div>
      )}

      {/* ── Serial Performance Lineup Modal ── */}
      {mounted && createPortal(
        <AnimatePresence>
          {showLineupModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[99990] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
              onClick={() => setShowLineupModal(false)}
            >
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="relative max-h-[88dvh] w-full max-w-2xl overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6 shadow-2xl flex flex-col"
              >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="grid size-9 place-items-center rounded-xl bg-[var(--brand)]/20 text-[var(--brand)]">
                    <Users className="size-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-base text-[var(--fg)]">
                      Live Stage Lineup &amp; Performance Queue
                    </h3>
                    <p className="text-xs text-[var(--fg-muted)]">
                      {comp.title || comp.name || "Competition"} • Real-time Arrival Order
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLineupModal(false)}
                  className="grid size-8 cursor-pointer place-items-center rounded-full text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)] transition-colors"
                >
                  <X className="size-4" />
                </button>
              </div>

              {/* Personalized User Position Banner */}
              {userQueueInfo && (
                <div className="mt-3.5 rounded-2xl border border-[var(--brand)]/40 bg-gradient-to-r from-[var(--brand)]/20 via-[var(--surface-2)] to-transparent p-3 sm:p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-md">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--brand)] text-white font-extrabold font-mono text-sm shadow-[0_0_15px_rgba(239,68,68,0.4)]">
                      #{userQueueInfo.order}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-[var(--fg)] text-xs truncate">
                          {userQueueInfo.isCurrent
                            ? "You Are Performing on Stage Now!"
                            : userQueueInfo.isNextUp
                            ? "You Are Next Up! (Report Backstage)"
                            : userQueueInfo.isCompleted
                            ? "Your Performance is Completed"
                            : userQueueInfo.isPresent
                            ? `You Are #${userQueueInfo.order} in Confirmed Stage Lineup`
                            : `Estimated Queue Position: #${userQueueInfo.order}`}
                        </span>
                        <span className={cn(
                          "rounded-full px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider",
                          userQueueInfo.isPresent
                            ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40"
                            : "bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40"
                        )}>
                          {userQueueInfo.isPresent ? "✓ Venue Checked In" : "⏳ Check-In Pending"}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--fg-muted)] mt-0.5">
                        {userQueueInfo.aheadCount > 0
                          ? `${userQueueInfo.aheadCount} participant${userQueueInfo.aheadCount === 1 ? "" : "s"} ahead in sequence.`
                          : "You are next in sequence to perform."}
                        {!userQueueInfo.isPresent && " Check in at the venue entrance desk when you arrive!"}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={scrollToMyLineupRow}
                    className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand)] hover:bg-[var(--brand)]/90 px-3 py-1.5 font-bold text-xs text-white shadow-sm transition-all shrink-0 hover:scale-102"
                  >
                    <Zap className="size-3.5" />
                    <span>Jump to My Row</span>
                  </button>
                </div>
              )}

              {/* Instant Search Bar */}
              <div className="relative mt-3">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--fg-subtle)]" />
                <input
                  type="text"
                  value={lineupSearch}
                  onChange={(e) => setLineupSearch(e.target.value)}
                  placeholder="Search by contestant name, email, chest #, or CRG ref..."
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] pl-10 pr-9 py-2 text-xs text-[var(--fg)] placeholder-[var(--fg-subtle)] focus:border-[var(--brand)] focus:outline-none"
                />
                {lineupSearch && (
                  <button
                    type="button"
                    onClick={() => setLineupSearch("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--fg-subtle)] hover:text-[var(--fg)]"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>

              {/* Status & Category Filter Tabs */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pb-2.5 border-b border-[var(--border)] text-xs">
                <button
                  type="button"
                  onClick={() => setLineupStatusFilter("ALL")}
                  className={cn(
                    "cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all",
                    lineupStatusFilter === "ALL"
                      ? "bg-[var(--brand)] text-white shadow-sm font-black"
                      : "border border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                  )}
                >
                  All ({stageData?.total_participants || stageData?.lineup?.length || 0})
                </button>
                <button
                  type="button"
                  onClick={() => setLineupStatusFilter("PRESENT")}
                  className={cn(
                    "cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all",
                    lineupStatusFilter === "PRESENT"
                      ? "bg-emerald-600 text-white shadow-sm font-black"
                      : "border border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                  )}
                >
                  ✓ Checked In ({stageData?.present_count ?? (stageData?.lineup || []).filter((p: any) => p.is_present).length})
                </button>
                <button
                  type="button"
                  onClick={() => setLineupStatusFilter("WAITING")}
                  className={cn(
                    "cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-bold transition-all",
                    lineupStatusFilter === "WAITING"
                      ? "bg-amber-600 text-white shadow-sm font-black"
                      : "border border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                  )}
                >
                  ⏳ Waiting Check-In ({Math.max(0, (stageData?.total_participants || (stageData?.lineup || []).length) - (stageData?.present_count ?? (stageData?.lineup || []).filter((p: any) => p.is_present).length))})
                </button>
              </div>

              {/* Scrollable Lineup List */}
              <div className="mt-3 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 custom-scrollbar">
                {(() => {
                  let list: any[] = Array.isArray(stageData?.lineup) ? stageData.lineup : [];
                  
                  if (lineupCategory !== "ALL") {
                    const catClean = lineupCategory.trim().toLowerCase();
                    list = list.filter((p: any) => {
                      const pCat = ((typeof p.category === "string" ? p.category : p.category?.name || p.division) || "General").trim().toLowerCase();
                      return pCat === catClean;
                    });
                  }

                  if (lineupStatusFilter === "PRESENT") {
                    list = list.filter((p: any) => Boolean(p.is_present || p.attendance_status === "PRESENT" || p.stage_status === "ON_STAGE" || p.stage_status === "COMPLETED"));
                  } else if (lineupStatusFilter === "WAITING") {
                    list = list.filter((p: any) => !Boolean(p.is_present || p.attendance_status === "PRESENT" || p.stage_status === "ON_STAGE" || p.stage_status === "COMPLETED"));
                  }

                  const q = lineupSearch.trim().toLowerCase();
                  if (q) {
                    list = list.filter((p: any) => {
                      const name = (p.participant_name || p.user_name || "").toLowerCase();
                      const ref = (p.registration_reference || "").toLowerCase();
                      const em = (p.user_email || "").toLowerCase();
                      const ph = (p.user_phone || "").toLowerCase();
                      return name.includes(q) || ref.includes(q) || em.includes(q) || ph.includes(q);
                    });
                  }

                  if (list.length === 0) {
                    return (
                      <div className="py-12 text-center text-xs text-[var(--fg-muted)]">
                        {lineupSearch ? `No contestant matches "${lineupSearch}".` : "No participants in this filter."}
                      </div>
                    );
                  }

                  return (
                    <div className="divide-y divide-[var(--border)]/60">
                      {list.map((p: any, idx: number) => {
                        const isMe = user?.email && (p.user_email || "").toLowerCase() === user.email.toLowerCase();
                        
                        const activePerformerEmail = (stageData?.has_active_performer && stageData?.current_performer?.user_email || "").toLowerCase().trim();
                        const activePerformerSubId = String(stageData?.has_active_performer && stageData?.current_performer?.submission_id || "").trim();
                        const activePerformerRegId = String(stageData?.has_active_performer && stageData?.current_performer?.registration_id || "").trim();

                        const pEmail = (p.user_email || "").toLowerCase().trim();
                        const pSubId = String(p.submission_id || p._id || "").trim();
                        const pRegId = String(p.registration_id || p._id || "").trim();

                        const matchesActivePerformer = Boolean(
                          stageData?.has_active_performer && (
                            (activePerformerEmail && pEmail === activePerformerEmail) ||
                            (activePerformerRegId && pRegId === activePerformerRegId) ||
                            (activePerformerSubId && pSubId === activePerformerSubId)
                          )
                        );

                        const isOnStage = !stageConcluded && matchesActivePerformer;
                        const isDone = !isOnStage && (p.stage_status === "COMPLETED" || stageConcluded || (!stageData?.has_active_performer && p.stage_status === "ON_STAGE"));
                        const isPresent = Boolean(p.is_present || p.attendance_status === "PRESENT");

                        return (
                          <div
                            key={p.registration_id || idx}
                            ref={isMe ? myLineupRowRef : null}
                            className={cn(
                              "flex items-center justify-between gap-3 py-3 px-3 rounded-xl transition-all",
                              isMe ? "bg-[var(--brand)]/15 border-2 border-[var(--brand)] ring-2 ring-[var(--brand)]/40 shadow-lg" : "hover:bg-[var(--surface-2)]/60",
                              isOnStage ? "bg-rose-500/10 border border-rose-500/40" : ""
                            )}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className={cn(
                                "font-mono text-xs font-bold w-7 text-center shrink-0 rounded-md py-0.5",
                                isPresent ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-extrabold" : "bg-[var(--surface-2)] text-[var(--fg-muted)]"
                              )}>
                                #{p.order || idx + 1}
                              </span>
                              <div className="relative shrink-0">
                                {p.avatar || p.user_photo ? (
                                  <img
                                    src={imageFor(p.avatar || p.user_photo, 1)}
                                    alt={p.participant_name}
                                    className="size-8 rounded-full object-cover border border-[var(--border)]"
                                  />
                                ) : (
                                  <div className="flex size-8 items-center justify-center rounded-full bg-[var(--surface-3)] text-xs font-bold text-[var(--fg-muted)]">
                                    {((p.participant_name || p.user_name || "P")[0] || "P").toUpperCase()}
                                  </div>
                                )}
                                {(p.is_verified || p.verified_badge) && (
                                  <span className="absolute -bottom-1 -right-1">
                                    <VerifiedBadge size="xs" />
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="font-semibold text-xs text-[var(--fg)] truncate">
                                    {p.participant_name || p.user_name}
                                  </p>
                                  {isMe && (
                                    <span className="rounded bg-[var(--brand)] px-1.5 py-0.2 text-[9.5px] font-black text-white">
                                      YOU
                                    </span>
                                  )}
                                  {(p.is_verified || p.verified_badge) && <VerifiedBadge size="xs" />}
                                  {p.category && (
                                    <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.2 text-[9px] font-bold text-violet-700 dark:text-violet-300">
                                      {p.category}
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-[10.5px] font-mono text-[var(--fg-subtle)]">
                                  <span className="whitespace-nowrap">{p.registration_reference}</span>
                                  {p.attended_at && isPresent && (
                                    <>
                                      <span>•</span>
                                      <span className="text-emerald-600 dark:text-emerald-400 font-sans flex items-center gap-1 whitespace-nowrap">
                                        <Clock className="size-2.5" /> Arrived {new Date(p.attended_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="shrink-0 text-right">
                              {isOnStage ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-500/40 px-2.5 py-0.5 text-[10px] font-extrabold text-rose-700 dark:text-rose-300 animate-pulse whitespace-nowrap">
                                  <Radio className="size-2.5" /> On Stage
                                </span>
                              ) : isDone ? (
                                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                  <CheckCircle2 className="size-3" /> Completed
                                </span>
                              ) : isPresent ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                                  <CheckCircle2 className="size-2.5" /> Checked In
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/25 px-2 py-0.5 text-[10px] font-medium text-amber-700/80 dark:text-amber-300/80 whitespace-nowrap">
                                  <Clock className="size-2.5" /> Waiting Check-In
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {/* Modal Footer */}
              <div className="mt-3.5 border-t border-[var(--border)] pt-3 flex items-center justify-between text-xs font-mono text-[var(--fg-muted)]">
                <span>
                  Showing {stageData?.lineup?.length || 0} contestants in dynamic live queue
                </span>
                <button
                  type="button"
                  onClick={() => setShowLineupModal(false)}
                  className="cursor-pointer rounded-xl bg-[var(--surface-2)] px-4 py-2 text-xs font-semibold text-[var(--fg)] hover:bg-[var(--surface-3)] transition-colors"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body
    )}

      {/* ── Ultra Pro & Premium Competition Share Modal ── */}
      <ShareCompetitionModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        comp={comp}
      />
    </section>
  );
}
