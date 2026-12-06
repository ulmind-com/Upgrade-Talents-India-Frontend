"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  User, Phone, MapPin, Users, Camera, ArrowRight, ArrowLeft,
  ShieldCheck, CheckCircle2, Sparkles, LogOut, CalendarCheck2, Check
} from "lucide-react";
import { authApi } from "@/lib/api";
import { useAuth } from "@/components/motion/Providers";
import { AuthShell, Field, FormAlert, Input, DateInput } from "@/components/ui/Form";
import { Button } from "@/components/ui/Primitives";
import { cn, imageFor } from "@/lib/utils";
import { isProfileIncomplete } from "@/lib/profile-completion";

const EASE = [0.16, 1, 0.3, 1] as const;

function formatReadableDob(iso: string): string | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (isNaN(dt.getTime())) return null;
  return dt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export default function CompleteProfilePage() {
  const router = useRouter();
  const { user, loading: authLoading, refresh: refreshAuth, logout } = useAuth();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const focusTimerRef = useRef<number | null>(null);
  const redirectTimerRef = useRef<number | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [dob, setDob] = useState("");
  const [address, setAddress] = useState("");
  const [parentPhone, setParentPhone] = useState("");

  // Mobile-only compact wizard step (Step 1 = Google Account done, Step 2 = Name & DOB, Step 3 = Mobile & Guardian)
  const [mobileStep, setMobileStep] = useState<2 | 3>(2);
  const [profileCreated, setProfileCreated] = useState(false);
  const [nextTarget, setNextTarget] = useState("/dashboard");

  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const qNext = sp.get("next");
      if (qNext && qNext.startsWith("/") && !qNext.startsWith("/complete-profile")) {
        setNextTarget(qNext);
      }
    }
    return () => {
      if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
      if (redirectTimerRef.current !== null) window.clearTimeout(redirectTimerRef.current);
    };
  }, []);

  // Scroll only if the focused input is actually obscured by the mobile keyboard or fixed top navbar
  const handleFormFocusCapture = (e: React.FocusEvent<HTMLFormElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target || !["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
    if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
    focusTimerRef.current = window.setTimeout(() => {
      const container = (target.closest("[data-field-row]") as HTMLElement | null) || target;
      const rect = container.getBoundingClientRect();
      const visibleH = window.visualViewport?.height ?? window.innerHeight;
      const topGuard = 24;
      const bottomGuard = visibleH - 16;
      if (rect.top < topGuard) {
        window.scrollBy({ top: rect.top - topGuard - 10, behavior: "smooth" });
      } else if (rect.bottom > bottomGuard) {
        window.scrollBy({ top: rect.bottom - bottomGuard + 14, behavior: "smooth" });
      }
    }, 280);
  };

  useEffect(() => {
    if (profileCreated) return;

    if (!authLoading && !user) {
      router.replace("/login");
      return;
    }

    if (user) {
      if (!isProfileIncomplete(user)) {
        router.replace(nextTarget || "/dashboard");
        return;
      }

      setName((prev) => prev || user.name || "");
      if (user.phone_number) setPhone((prev) => prev || String(user.phone_number));
      if (user.date_of_birth) setDob((prev) => prev || user.date_of_birth.slice(0, 10));
      if (user.address) setAddress((prev) => prev || user.address);
      if (user.parent_phone_number) setParentPhone((prev) => prev || String(user.parent_phone_number));
      if (user.profile_photo) setPhotoPreview((prev) => prev || user.profile_photo);
    }
  }, [authLoading, user, router, profileCreated, nextTarget]);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = () => setPhotoPreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const cleanPhone = phone.replace(/\D/g, "");
  const cleanParentPhone = parentPhone.replace(/\D/g, "");

  const completion = useMemo(() => {
    const checks = [
      Boolean(name.trim()),
      Boolean(dob),
      cleanPhone.length >= 10,
      cleanParentPhone.length >= 10,
      Boolean(address.trim()),
    ];
    const done = checks.filter(Boolean).length;
    return { done, total: 5, pct: Math.round((done / 5) * 100) };
  }, [name, dob, cleanPhone, cleanParentPhone, address]);

  const clearFieldError = (key: string) => {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleMobileNext = () => {
    setFormError(null);
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Enter your full name.";
    if (!dob) errs.dob = "Select your date of birth.";

    if (Object.keys(errs).length > 0) {
      setErrors((prev) => ({ ...prev, ...errs }));
      setFormError("Please enter your name and date of birth to continue.");
      return;
    }

    setMobileStep(3);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = "Enter your full name.";
    if (!cleanPhone || cleanPhone.length < 10) errs.phone = "Enter a valid 10-digit mobile number.";
    if (!dob) errs.dob = "Select your date of birth.";
    if (!address.trim()) errs.address = "Enter your complete residential address.";
    if (!cleanParentPhone || cleanParentPhone.length < 10) {
      errs.parentPhone = "Enter a valid 10-digit parent or guardian phone number.";
    }

    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      if (errs.name || errs.dob) {
        setMobileStep(2);
      }
      setFormError("Please fill out all mandatory fields below.");
      return;
    }

    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("name", name.trim());
      fd.append("phone_number", cleanPhone);
      fd.append("date_of_birth", dob);
      fd.append("address", address.trim());
      fd.append("parent_phone_number", cleanParentPhone);
      if (photoFile) fd.append("profile_photo", photoFile);

      await authApi.completeProfile(fd);
      setProfileCreated(true);
      await refreshAuth().catch(() => {});

      redirectTimerRef.current = window.setTimeout(() => {
        router.replace(nextTarget || "/dashboard");
      }, 1200);
    } catch (err: any) {
      setFormError(err?.message || "Could not save your profile details. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-dvh flex items-center justify-center">
        <div className="size-8 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--accent)]" />
      </div>
    );
  }

  const readableDob = formatReadableDob(dob);
  const avatarInitial = (name || user?.email || "U").trim().charAt(0).toUpperCase();

  if (profileCreated) {
    return (
      <AuthShell
        compactMobile
        eyebrow="All Set"
        title="Profile Ready"
        subtitle="Your official Upgrade Talents India artist profile is live."
        aside={
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, ease: EASE }}
            className="relative aspect-[4/5] overflow-hidden rounded-[var(--radius-2xl)] border border-[var(--border)]"
          >
            <img src={imageFor(null, 3)} alt="" className="size-full object-cover" />
            <div className="absolute inset-0" style={{ background: "linear-gradient(200deg, transparent, var(--bg) 92%)" }} aria-hidden />
          </motion.div>
        }
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.4, ease: EASE }}
          className="rounded-3xl border border-[color-mix(in_srgb,var(--success)_45%,transparent)] bg-[var(--surface)] p-6 sm:p-8 text-center shadow-2xl"
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 280, damping: 18, delay: 0.08 }}
            className="mx-auto grid size-16 place-items-center rounded-full bg-[color-mix(in_srgb,var(--success)_18%,transparent)] border-2 border-[var(--success)] text-[var(--success)] shadow-lg shadow-[var(--success)]/20"
          >
            <CheckCircle2 className="size-9" strokeWidth={2.4} aria-hidden />
          </motion.div>
          <h2 className="mt-4 font-display text-xl sm:text-2xl font-bold text-[var(--fg)]">
            Profile Created Successfully!
          </h2>
          <p className="mt-1.5 text-[13px] sm:text-sm text-[var(--fg-muted)]">
            Welcome aboard, <span className="font-semibold text-[var(--fg)]">{name.trim() || "Artist"}</span>. Taking you inside…
          </p>
          <div className="mt-5 flex items-center justify-center gap-2 text-xs font-mono text-[var(--success)]">
            <span className="size-2 rounded-full bg-[var(--success)] animate-ping" />
            <span>Opening your account</span>
          </div>
        </motion.div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      compactMobile
      eyebrow="Quick Setup"
      title="Complete Your Profile"
      subtitle="Finish setting up your artist profile to unlock instant registrations, passes, and official certificates."
      aside={
        <motion.div
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, ease: EASE }}
          className="relative aspect-[4/5] overflow-hidden rounded-[var(--radius-2xl)] border border-[var(--border)]"
        >
          <img src={imageFor(null, 3)} alt="" className="size-full object-cover" />
          <div className="absolute inset-0" style={{ background: "linear-gradient(200deg, transparent, var(--bg) 92%)" }} aria-hidden />
          <ul className="absolute inset-x-8 bottom-8 flex flex-col gap-4">
            {[
              { Icon: ShieldCheck, t: "Verified identity for all contests & prizes" },
              { Icon: Sparkles, t: "Official certificates issued in your name" },
              { Icon: Users, t: "Guardian emergency safety contact record" },
            ].map((f) => (
              <li key={f.t} className="flex items-center gap-3 text-sm text-white/90">
                <span className="grid size-9 shrink-0 place-items-center rounded-full" style={{ background: "var(--grad-brand)" }}>
                  <f.Icon className="size-4 text-white" aria-hidden />
                </span>
                {f.t}
              </li>
            ))}
          </ul>
        </motion.div>
      }
    >
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        onFocusCapture={handleFormFocusCapture}
        noValidate
        className="flex w-full min-w-0 max-w-full flex-col gap-3.5 md:gap-5 pb-6"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handlePhotoChange}
        />

        {formError && <FormAlert tone="error">{formError}</FormAlert>}

        {/* ════════════════════════════════════════════════════════════════
            MOBILE VIEW (< md): COMPACT 3-STEP CARD WIZARD (NO SCROLLING)
            ════════════════════════════════════════════════════════════════ */}
        <div className="flex flex-col gap-3 md:hidden">
          {/* Compact 3-Step Indicator Bar */}
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2">
            <div className="flex items-center justify-center gap-1.5 rounded-xl bg-[color-mix(in_srgb,var(--success)_14%,transparent)] px-2 py-1.5 text-[11px] font-bold text-[var(--success)]">
              <span className="grid size-4 shrink-0 place-items-center rounded-full bg-[var(--success)] text-white">
                <Check className="size-2.5" strokeWidth={3} />
              </span>
              <span className="truncate">1. Google</span>
            </div>
            <button
              type="button"
              onClick={() => setMobileStep(2)}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-[11px] font-bold transition-colors",
                mobileStep === 2
                  ? "text-white shadow-sm"
                  : name.trim() && dob
                  ? "bg-[color-mix(in_srgb,var(--success)_14%,transparent)] text-[var(--success)]"
                  : "text-[var(--fg-muted)]"
              )}
              style={mobileStep === 2 ? { background: "var(--grad-brand)" } : undefined}
            >
              <span
                className={cn(
                  "grid size-4 shrink-0 place-items-center rounded-full text-[9.5px] font-mono",
                  mobileStep === 2
                    ? "bg-white/25 text-white"
                    : name.trim() && dob
                    ? "bg-[var(--success)] text-white"
                    : "bg-[var(--surface-2)] text-[var(--fg-muted)]"
                )}
              >
                {mobileStep !== 2 && name.trim() && dob ? <Check className="size-2.5" strokeWidth={3} /> : "2"}
              </span>
              <span className="truncate">2. Details</span>
            </button>
            <div
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-[11px] font-bold transition-colors",
                mobileStep === 3 ? "text-white shadow-sm" : "text-[var(--fg-muted)]"
              )}
              style={mobileStep === 3 ? { background: "var(--grad-brand)" } : undefined}
            >
              <span
                className={cn(
                  "grid size-4 shrink-0 place-items-center rounded-full text-[9.5px] font-mono",
                  mobileStep === 3 ? "bg-white/25 text-white" : "bg-[var(--surface-2)] text-[var(--fg-muted)]"
                )}
              >
                3
              </span>
              <span className="truncate">3. Contact</span>
            </div>
          </div>

          {/* Compact Google Account + Optional Photo Strip */}
          <div className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="relative shrink-0 cursor-pointer"
              aria-label="Change profile photo"
            >
              <div
                className="size-11 rounded-full p-[2px]"
                style={{ background: "var(--grad-brand)" }}
              >
                <div className="size-full overflow-hidden rounded-full grid place-items-center bg-[var(--surface-2)] text-[var(--fg)] font-display text-base font-bold">
                  {photoPreview ? (
                    <img src={photoPreview} alt="Profile preview" className="size-full object-cover" />
                  ) : (
                    <span>{avatarInitial}</span>
                  )}
                </div>
              </div>
              <span
                className="absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-full border border-[var(--surface)] text-white"
                style={{ background: "var(--grad-brand)" }}
              >
                <Camera className="size-2.5" />
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1 text-[10px] font-semibold text-[var(--success)]">
                <CheckCircle2 className="size-3 shrink-0" />
                <span>Google Account Linked</span>
              </div>
              <p className="truncate text-xs font-semibold text-[var(--fg)]">
                {user?.email || "Artist Profile"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)]"
            >
              {photoPreview ? "Photo" : "+ Photo"}
            </button>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {mobileStep === 2 ? (
              <motion.div
                key="mobile-step-2"
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.22, ease: EASE }}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm space-y-3.5"
              >
                <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
                  <div className="flex items-center gap-2">
                    <span
                      className="grid size-6 place-items-center rounded-lg text-[10.5px] font-mono font-bold text-white"
                      style={{ background: "var(--grad-brand)" }}
                    >
                      02
                    </span>
                    <span className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--fg)] font-mono">
                      Your Name &amp; Birth Date
                    </span>
                  </div>
                  <span className="text-[10.5px] font-mono text-[var(--fg-muted)]">Step 2/3</span>
                </div>

                <div data-field-row>
                  <Field label="Full Name" error={errors.name} required>
                    {({ id, describedBy, invalid }) => (
                      <div className="group relative min-w-0">
                        <Input
                          id={id}
                          autoComplete="name"
                          enterKeyHint="next"
                          value={name}
                          onChange={(e) => {
                            setName(e.target.value);
                            clearFieldError("name");
                          }}
                          aria-describedby={describedBy}
                          invalid={invalid}
                          placeholder="Enter your full name"
                          className="pl-10 pr-9"
                        />
                        <User
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[var(--fg-subtle)]"
                          aria-hidden
                        />
                        {name.trim().length >= 2 && (
                          <CheckCircle2 className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 size-4 text-[var(--success)]" aria-hidden />
                        )}
                      </div>
                    )}
                  </Field>
                </div>

                <div data-field-row>
                  <Field label="Date of Birth" error={errors.dob} hint="Verifies your age category" required>
                    {({ id, describedBy, invalid }) => (
                      <div className="space-y-1.5 min-w-0">
                        <DateInput
                          id={id}
                          value={dob}
                          onChange={(e) => {
                            setDob(e.target.value);
                            clearFieldError("dob");
                          }}
                          aria-describedby={describedBy}
                          invalid={invalid}
                        />
                        {readableDob && (
                          <p className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] px-2.5 py-1 text-[11px] font-medium text-[var(--fg-muted)]">
                            <CalendarCheck2 className="size-3.5 text-[var(--success)]" aria-hidden />
                            Selected: <span className="font-semibold text-[var(--fg)]">{readableDob}</span>
                          </p>
                        )}
                      </div>
                    )}
                  </Field>
                </div>

                <Button
                  type="button"
                  size="lg"
                  onClick={handleMobileNext}
                  className="w-full min-h-11 py-3 font-bold text-sm shadow-lg shadow-[var(--accent)]/20"
                >
                  Next: Contact Details <ArrowRight className="size-4 shrink-0" aria-hidden />
                </Button>
              </motion.div>
            ) : (
              <motion.div
                key="mobile-step-3"
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 16 }}
                transition={{ duration: 0.22, ease: EASE }}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
                  <div className="flex items-center gap-2">
                    <span className="grid size-6 place-items-center rounded-lg bg-[color-mix(in_srgb,var(--success)_18%,transparent)] text-[10.5px] font-mono font-bold text-[var(--success)]">
                      03
                    </span>
                    <span className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--fg)] font-mono">
                      Mobile &amp; Guardian Details
                    </span>
                  </div>
                  <span className="text-[10.5px] font-mono text-[var(--fg-muted)]">Step 3/3</span>
                </div>

                <div data-field-row>
                  <Field label="Mobile Number" error={errors.phone} required>
                    {({ id, describedBy, invalid }) => (
                      <div className="group relative min-w-0">
                        <Input
                          id={id}
                          type="tel"
                          inputMode="numeric"
                          enterKeyHint="next"
                          autoComplete="tel-national"
                          maxLength={14}
                          value={phone}
                          onChange={(e) => {
                            setPhone(e.target.value);
                            clearFieldError("phone");
                          }}
                          aria-describedby={describedBy}
                          invalid={invalid}
                          placeholder="10-digit WhatsApp / mobile"
                          className="pl-10 pr-11"
                        />
                        <Phone
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[var(--fg-subtle)]"
                          aria-hidden
                        />
                        <span
                          className={cn(
                            "pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[10px] font-bold",
                            cleanPhone.length >= 10 ? "text-[var(--success)]" : "text-[var(--fg-subtle)]"
                          )}
                        >
                          {Math.min(cleanPhone.length, 10)}/10
                        </span>
                      </div>
                    )}
                  </Field>
                </div>

                <div data-field-row>
                  <Field label="Guardian Phone" error={errors.parentPhone} required>
                    {({ id, describedBy, invalid }) => (
                      <div className="group relative min-w-0">
                        <Input
                          id={id}
                          type="tel"
                          inputMode="numeric"
                          enterKeyHint="next"
                          maxLength={14}
                          value={parentPhone}
                          onChange={(e) => {
                            setParentPhone(e.target.value);
                            clearFieldError("parentPhone");
                          }}
                          aria-describedby={describedBy}
                          invalid={invalid}
                          placeholder="Parent / guardian 10-digit no."
                          className="pl-10 pr-11"
                        />
                        <Users
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[var(--fg-subtle)]"
                          aria-hidden
                        />
                        <span
                          className={cn(
                            "pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[10px] font-bold",
                            cleanParentPhone.length >= 10 ? "text-[var(--success)]" : "text-[var(--fg-subtle)]"
                          )}
                        >
                          {Math.min(cleanParentPhone.length, 10)}/10
                        </span>
                      </div>
                    )}
                  </Field>
                </div>

                <div data-field-row>
                  <Field label="City &amp; Address" error={errors.address} required>
                    {({ id, describedBy, invalid }) => (
                      <div className="group relative min-w-0">
                        <Input
                          id={id}
                          autoComplete="street-address"
                          enterKeyHint="done"
                          value={address}
                          onChange={(e) => {
                            setAddress(e.target.value);
                            clearFieldError("address");
                          }}
                          aria-describedby={describedBy}
                          invalid={invalid}
                          placeholder="House / Street, City, State, Pincode"
                          className="pl-10 pr-9"
                        />
                        <MapPin
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[var(--fg-subtle)]"
                          aria-hidden
                        />
                        {address.trim().length >= 5 && (
                          <CheckCircle2 className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 size-4 text-[var(--success)]" aria-hidden />
                        )}
                      </div>
                    )}
                  </Field>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    onClick={() => {
                      setFormError(null);
                      setMobileStep(2);
                    }}
                    className="shrink-0 min-h-11 px-4 text-xs font-semibold"
                  >
                    <ArrowLeft className="size-3.5" aria-hidden /> Back
                  </Button>
                  <Button
                    type="submit"
                    size="lg"
                    loading={loading}
                    className="flex-1 min-h-11 py-3 text-sm font-bold shadow-lg shadow-[var(--accent)]/20"
                  >
                    Continue <ArrowRight className="size-4 shrink-0" aria-hidden />
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ════════════════════════════════════════════════════════════════
            DESKTOP VIEW (md+): FULL PROFILE FORM (UNCHANGED LAYOUT)
            ════════════════════════════════════════════════════════════════ */}
        <div className="hidden md:flex md:flex-col md:gap-5">
          {/* ── ARTIST HEADER + COMPLETION METER CARD ── */}
          <div className="relative overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)]/90 p-5 shadow-[0_18px_45px_-28px_rgba(0,0,0,0.5)] backdrop-blur-xl">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-12 -top-12 size-36 rounded-full opacity-20 blur-2xl"
              style={{ background: "var(--grad-brand)" }}
            />
            <div className="relative flex items-center gap-4 min-w-0">
              <div
                className="relative shrink-0 group cursor-pointer"
                onClick={() => fileInputRef.current?.click()}
                title="Tap to select profile photo"
              >
                <div
                  className="size-20 rounded-full p-[2.5px] shadow-lg transition-transform duration-300 group-hover:scale-105"
                  style={{ background: "var(--grad-brand)" }}
                >
                  <div className="size-full overflow-hidden rounded-full grid place-items-center bg-[var(--surface-2)] text-[var(--fg)] font-display text-2xl font-bold">
                    {photoPreview ? (
                      <img src={photoPreview} alt="Profile preview" className="size-full object-cover" />
                    ) : (
                      <span>{avatarInitial}</span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  aria-label="Upload photo"
                  className="absolute -bottom-0.5 -right-0.5 grid size-7 place-items-center rounded-full border-2 border-[var(--surface)] text-white shadow-md transition-transform hover:scale-110 active:scale-95 cursor-pointer"
                  style={{ background: "var(--grad-brand)" }}
                >
                  <Camera className="size-3.5" />
                </button>
              </div>

              <div className="min-w-0 flex-1">
                <div className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--success)]">
                  <CheckCircle2 className="size-3 shrink-0" />
                  <span className="truncate">Google Account Verified</span>
                </div>
                <p className="mt-1.5 truncate text-sm font-semibold text-[var(--fg)]">
                  {user?.email || "Artist Profile"}
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-0.5 text-[11.5px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                >
                  {photoPreview ? "Change profile photo" : "Add artist photo"}
                </button>
              </div>
            </div>

            {/* Live progress bar */}
            <div className="mt-4 pt-3 border-t border-[var(--border)]">
              <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.14em]">
                <span className="text-[var(--fg-muted)]">
                  Profile Readiness • {completion.done}/{completion.total}
                </span>
                <span className={cn("font-bold", completion.done === 5 ? "text-[var(--success)]" : "text-[var(--accent)]")}>
                  {completion.pct}%
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)] border border-[var(--border)]">
                <div
                  className="h-full rounded-full transition-all duration-500 ease-out"
                  style={{
                    width: `${completion.pct}%`,
                    background: completion.done === 5 ? "var(--success)" : "var(--grad-brand)",
                  }}
                />
              </div>
            </div>
          </div>

          {/* ── CARD 1: PERSONAL IDENTITY ── */}
          <div className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/85 p-5 shadow-sm backdrop-blur-md space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="grid size-6.5 shrink-0 place-items-center rounded-lg text-[11px] font-mono font-bold text-white"
                  style={{ background: "var(--grad-brand)" }}
                >
                  01
                </span>
                <span className="truncate text-xs font-bold uppercase tracking-[0.14em] text-[var(--fg)] font-mono">
                  Personal Identity
                </span>
              </div>
              {name.trim() && dob && (
                <CheckCircle2 className="size-4 shrink-0 text-[var(--success)]" aria-hidden />
              )}
            </div>

            <div data-field-row>
              <Field label="Full Name" error={errors.name} required>
                {({ id, describedBy, invalid }) => (
                  <div className="group relative min-w-0">
                    <Input
                      id={id}
                      autoComplete="name"
                      enterKeyHint="next"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        clearFieldError("name");
                      }}
                      aria-describedby={describedBy}
                      invalid={invalid}
                      placeholder="Enter your full name"
                      className="pl-11 pr-10"
                    />
                    <User
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--fg-subtle)] transition-colors group-focus-within:text-[var(--accent)]"
                      aria-hidden
                    />
                    {name.trim().length >= 2 && (
                      <CheckCircle2 className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--success)]" aria-hidden />
                    )}
                  </div>
                )}
              </Field>
            </div>

            <div data-field-row>
              <Field label="Date of Birth" error={errors.dob} hint="Used to verify age category for competitions" required>
                {({ id, describedBy, invalid }) => (
                  <div className="space-y-1.5 min-w-0">
                    <DateInput
                      id={id}
                      value={dob}
                      onChange={(e) => {
                        setDob(e.target.value);
                        clearFieldError("dob");
                      }}
                      aria-describedby={describedBy}
                      invalid={invalid}
                    />
                    {readableDob && (
                      <p className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--fg-muted)]">
                        <CalendarCheck2 className="size-3.5 text-[var(--success)]" aria-hidden />
                        Selected: <span className="font-semibold text-[var(--fg)]">{readableDob}</span>
                      </p>
                    )}
                  </div>
                )}
              </Field>
            </div>
          </div>

          {/* ── CARD 2: CONTACT & GUARDIAN SAFETY ── */}
          <div className="min-w-0 rounded-2xl border border-[var(--border)] bg-[var(--surface)]/85 p-5 shadow-sm backdrop-blur-md space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="grid size-6.5 shrink-0 place-items-center rounded-lg bg-[color-mix(in_srgb,var(--success)_18%,transparent)] text-[11px] font-mono font-bold text-[var(--success)]">
                  02
                </span>
                <span className="truncate text-xs font-bold uppercase tracking-[0.14em] text-[var(--fg)] font-mono">
                  Contact &amp; Guardian
                </span>
              </div>
              {cleanPhone.length >= 10 && cleanParentPhone.length >= 10 && (
                <CheckCircle2 className="size-4 shrink-0 text-[var(--success)]" aria-hidden />
              )}
            </div>

            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <div data-field-row className="min-w-0">
                <Field label="Mobile Number" error={errors.phone} hint="10-digit WhatsApp / active number" required>
                  {({ id, describedBy, invalid }) => (
                    <div className="group relative min-w-0">
                      <Input
                        id={id}
                        type="tel"
                        inputMode="numeric"
                        enterKeyHint="next"
                        autoComplete="tel-national"
                        maxLength={14}
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          clearFieldError("phone");
                        }}
                        aria-describedby={describedBy}
                        invalid={invalid}
                        placeholder="98765 43210"
                        className="pl-11 pr-11"
                      />
                      <Phone
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--fg-subtle)] transition-colors group-focus-within:text-[var(--accent)]"
                        aria-hidden
                      />
                      <span
                        className={cn(
                          "pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[10px] font-bold",
                          cleanPhone.length >= 10 ? "text-[var(--success)]" : "text-[var(--fg-subtle)]"
                        )}
                      >
                        {Math.min(cleanPhone.length, 10)}/10
                      </span>
                    </div>
                  )}
                </Field>
              </div>

              <div data-field-row className="min-w-0">
                <Field label="Guardian Phone" error={errors.parentPhone} hint="Emergency parent/guardian number" required>
                  {({ id, describedBy, invalid }) => (
                    <div className="group relative min-w-0">
                      <Input
                        id={id}
                        type="tel"
                        inputMode="numeric"
                        enterKeyHint="next"
                        maxLength={14}
                        value={parentPhone}
                        onChange={(e) => {
                          setParentPhone(e.target.value);
                          clearFieldError("parentPhone");
                        }}
                        aria-describedby={describedBy}
                        invalid={invalid}
                        placeholder="98765 43211"
                        className="pl-11 pr-11"
                      />
                      <Users
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--fg-subtle)] transition-colors group-focus-within:text-[var(--accent)]"
                        aria-hidden
                      />
                      <span
                        className={cn(
                          "pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[10px] font-bold",
                          cleanParentPhone.length >= 10 ? "text-[var(--success)]" : "text-[var(--fg-subtle)]"
                        )}
                      >
                        {Math.min(cleanParentPhone.length, 10)}/10
                      </span>
                    </div>
                  )}
                </Field>
              </div>
            </div>

            <div data-field-row className="min-w-0">
              <Field label="Residential Address" error={errors.address} hint="City, State & Pincode for certificates and prizes" required>
                {({ id, describedBy, invalid }) => (
                  <div className="group relative min-w-0">
                    <Input
                      id={id}
                      autoComplete="street-address"
                      enterKeyHint="done"
                      value={address}
                      onChange={(e) => {
                        setAddress(e.target.value);
                        clearFieldError("address");
                      }}
                      aria-describedby={describedBy}
                      invalid={invalid}
                      placeholder="House / Street, City, State, Pincode"
                      className="pl-11 pr-10"
                    />
                    <MapPin
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--fg-subtle)] transition-colors group-focus-within:text-[var(--accent)]"
                      aria-hidden
                    />
                    {address.trim().length >= 5 && (
                      <CheckCircle2 className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 size-4 text-[var(--success)]" aria-hidden />
                    )}
                  </div>
                )}
              </Field>
            </div>
          </div>

          <Button
            type="submit"
            size="lg"
            loading={loading}
            className="mt-1 w-full min-h-12.5 h-auto py-3.5 px-8 text-[15px] font-bold shadow-xl shadow-[var(--accent)]/20 active:scale-[0.99] transition-transform cursor-pointer"
          >
            Save Details &amp; Continue <ArrowRight className="size-4 shrink-0" aria-hidden />
          </Button>
        </div>

        <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-[var(--fg-subtle)]">
          <ShieldCheck className="size-3.5 shrink-0 text-[var(--success)]" />
          <span>256-bit Secure SSL • Official Talent Identity</span>
        </p>

        <div className="flex items-center justify-center pt-0.5">
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 py-1.5 text-xs font-medium text-[var(--fg-subtle)] hover:text-[var(--danger)] transition-colors cursor-pointer"
          >
            <LogOut className="size-3.5" /> Sign out and finish later
          </button>
        </div>
      </form>
    </AuthShell>
  );
}
