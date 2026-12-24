"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import { AnimatePresence, motion, useScroll, useMotionValueEvent } from "framer-motion";
import {
  Menu, X, Sparkles, Ticket, User, LogOut, LayoutDashboard,
  ShoppingBag, ChevronDown, Package, Crown, Award, Coins,
  Gavel, ScanLine, Trophy, ShieldCheck
} from "lucide-react";
import { NotificationBell } from "@/components/notifications/NotificationPanel";
import { useCart } from "@/components/shop/CartProvider";
import ThemeSwitch from "@/components/ui/ThemeSwitch";
import { Button, Magnetic } from "@/components/ui/Primitives";
import { useAuth, useTheme } from "@/components/motion/Providers";
import { cn, isUsableImageUrl } from "@/lib/utils";
import VerifiedBadge from "@/components/ui/VerifiedBadge";
import BrandLogo from "@/components/ui/BrandLogo";
import { CardSnow, SnowChunks, useSnowPile } from "@/components/layout/SnowLedge";

const NAV = [
  { label: "Home", href: "/" },
  { label: "Events", href: "/events" },
  { label: "Competitions", href: "/competitions" },
  { label: "Leaderboard", href: "/leaderboard" },
  { label: "Shop", href: "/shop" },
  { label: "VIP", href: "/vip" },
  { label: "Courses", href: "/courses" },
  { label: "Workshops", href: "/workshops" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
];

type DesktopNavItem = {
  label: string;
  href?: string;
  children?: { label: string; href: string }[];
};

// Desktop groups the learning pages into a dropdown to keep the bar uncluttered.
const DESKTOP: DesktopNavItem[] = [
  { label: "Home", href: "/" },
  { label: "Events", href: "/events" },
  { label: "Competitions", href: "/competitions" },
  { label: "Leaderboard", href: "/leaderboard" },
  { label: "Shop", href: "/shop" },
  { label: "VIP", href: "/vip" },
  { label: "Learn", children: [{ label: "Courses", href: "/courses" }, { label: "Workshops", href: "/workshops" }] },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
];

const JUDGE_NAV = [
  { label: "Judges Scoring Portal", href: "/judge" },
  { label: "Competitions", href: "/competitions" },
  { label: "Leaderboard", href: "/leaderboard" },
];

const JUDGE_DESKTOP: DesktopNavItem[] = [
  { label: "Scoring Panel", href: "/judge" },
  { label: "Competitions", href: "/competitions" },
  { label: "Leaderboard", href: "/leaderboard" },
];

const VOLUNTEER_NAV = [
  { label: "Ticket Scanner Terminal", href: "/volunteer" },
];

const VOLUNTEER_DESKTOP: DesktopNavItem[] = [
  { label: "Scanner Terminal", href: "/volunteer" },
];

export default function Navbar({ brandName = "UPGRADE TALENTS INDIA", logo }: { brandName?: string; logo?: string }) {
  const router = useRouter();
  const { user, logout, isJudge, isVolunteer } = useAuth();
  const { theme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isLight = mounted && (theme === "blue" || theme === "light");
  const logoSrc = isLight ? "/logo-festive-light.png" : "/logo-festive-dark.png";

  const brandHref = isJudge ? "/judge" : isVolunteer ? "/volunteer" : "/";
  const desktopNav = isJudge ? JUDGE_DESKTOP : isVolunteer ? VOLUNTEER_DESKTOP : DESKTOP;
  const mobileNav = isJudge ? JUDGE_NAV : isVolunteer ? VOLUNTEER_NAV : NAV;

  const pathname = usePathname();
  const { count, setOpen: openCart } = useCart();

  const handleSignOut = () => {
    setUserDropdownOpen(false);
    logout();
  };
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const userDropdownRef = useRef<HTMLDivElement>(null);
  const navPillRef = useRef<HTMLElement>(null);
  const [navPillWidth, setNavPillWidth] = useState(0);
  const navSnow = useSnowPile(600, 0.35);
  const { scrollY } = useScroll();

  useEffect(() => {
    const el = navPillRef.current;
    if (!el) return;
    const measure = () => setNavPillWidth(Math.round(el.getBoundingClientRect().width));
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useMotionValueEvent(scrollY, "change", (v) => {
    const next = v > 30;
    setScrolled((prev) => (prev === next ? prev : next));
  });

  useEffect(() => {
    setOpen(false);
    setUserDropdownOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  // Click outside listener for user dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userDropdownRef.current && !userDropdownRef.current.contains(event.target as Node)) {
        setUserDropdownOpen(false);
      }
    }
    if (userDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [userDropdownOpen]);

  return (
    <>
      <header
        className={cn(
          "fixed inset-x-0 top-0 z-[80] transform-gpu transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]",
          scrolled ? "py-2 sm:py-2.5" : "py-4 sm:py-5"
        )}
      >
        {/* Full-width protective backdrop when scrolled — prevents text bleed & overlaps */}
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-0 -z-10 transition-opacity duration-300",
            scrolled
              ? "opacity-100 bg-[var(--bg)]/95 md:backdrop-blur-2xl border-b border-[var(--border)] shadow-[0_12px_32px_-10px_rgba(0,0,0,0.5)]"
              : "opacity-0"
          )}
        />

        {/* Top scrim — keeps nav legible over bright hero imagery at page top */}
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-x-0 top-0 h-32 transition-opacity duration-500",
            scrolled ? "opacity-0" : "opacity-100"
          )}
          style={{
            background: isLight
              ? "linear-gradient(180deg, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.3) 45%, transparent 100%)"
              : "linear-gradient(180deg, rgba(0,0,0,0.62) 0%, rgba(0,0,0,0.34) 45%, transparent 100%)",
          }}
        />

        {/* Outer container with optimized padding preventing right-side overflow */}
        <div className="mx-auto w-full max-w-[1440px] px-3 sm:px-5 lg:px-6 xl:px-8 relative">
          <nav
            ref={navPillRef}
            onMouseEnter={navSnow.knock}
            onTouchStart={navSnow.knock}
            className={cn(
              "relative flex items-center justify-between gap-2.5 sm:gap-4 xl:gap-5 rounded-full px-3.5 py-2 transition-all duration-300 sm:px-4 md:px-5 md:py-2.5",
              scrolled
                ? "bg-[var(--surface-2)]/90 backdrop-blur-2xl border border-[var(--border-strong)] shadow-[0_16px_40px_-20px_rgba(0,0,0,0.8)]"
                : isLight
                ? "border border-black/10 bg-white/90 backdrop-blur-md shadow-md text-slate-900"
                : "on-media border border-white/10 bg-black/25 backdrop-blur-md text-white"
            )}
          >
            {/* Settling snow hugging the navbar pill top edge (above the logo) */}
            {navPillWidth > 0 && (
              <>
                <CardSnow pile={navSnow} width={navPillWidth} radius={32} maxPile={8} dripCount={5} />
                <SnowChunks
                  pile={navSnow}
                  origins={[
                    { x: Math.min(110, navPillWidth * 0.2), y: 0, spread: Math.min(160, navPillWidth * 0.35), count: 8 },
                    { x: navPillWidth / 2, y: 0, spread: Math.max(80, navPillWidth * 0.5), count: 10 },
                  ]}
                />
              </>
            )}
            {/* Brand */}
            <Link href={brandHref} className="group flex shrink-0 items-center gap-2 sm:gap-2.5" aria-label={`${brandName} home`}>
              <BrandLogo
                src={logoSrc}
                alt={brandName}
                imgClassName="h-8 sm:h-9 md:h-10 lg:h-11 w-auto object-contain transition-all duration-300 group-hover:opacity-90 group-hover:scale-105"
              />
              {isJudge && (
                <span className="rounded-md bg-orange-500/15 border border-orange-500/35 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-300 flex items-center gap-1">
                  <Gavel className="size-3" /> Judge
                </span>
              )}
              {isVolunteer && (
                <span className="rounded-md bg-neutral-500/15 border border-neutral-500/30 px-1.5 py-0.5 text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-neutral-700 dark:text-neutral-200 flex items-center gap-1">
                  <ScanLine className="size-3" /> Scanner
                </span>
              )}
            </Link>

            {/* Desktop nav links */}
            <ul className="hidden items-center gap-0.5 xl:flex shrink-0">
              {desktopNav.map((item) => {
                if (item.children) {
                  const active = item.children.some((c) => pathname.startsWith(c.href));
                  return (
                    <li key={item.label} className="group relative">
                      <button
                        className={cn(
                          "relative flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[12.5px] 2xl:px-3 2xl:text-[13px] font-medium transition-colors duration-300",
                          active ? "text-[var(--fg)]" : "text-[var(--fg-muted)] group-hover:text-[var(--fg)]"
                        )}
                      >
                        {item.label}
                        <ChevronDown className="size-3.5 transition-transform duration-300 group-hover:rotate-180" aria-hidden />
                      </button>
                      <div className="invisible absolute left-1/2 top-full z-50 w-44 -translate-x-1/2 pt-2 opacity-0 transition-all duration-200 group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                        <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-[0_24px_50px_-22px_rgba(0,0,0,0.55)]">
                          {item.children.map((c) => (
                            <Link
                              key={c.href}
                              href={c.href}
                              className={cn(
                                "block rounded-xl px-3.5 py-2.5 text-[12.5px] font-medium transition-colors",
                                pathname.startsWith(c.href) ? "bg-[var(--surface-2)] text-[var(--fg)]" : "text-[var(--fg-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--fg)]"
                              )}
                            >
                              {c.label}
                            </Link>
                          ))}
                        </div>
                      </div>
                    </li>
                  );
                }
                const active = item.href === "/" ? pathname === "/" : pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href!));
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href!}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative block whitespace-nowrap rounded-full px-2.5 py-1.5 text-[12.5px] 2xl:px-3 2xl:text-[13px] font-medium transition-colors duration-300",
                        active ? "text-[var(--fg)]" : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="nav-pill"
                          className="absolute inset-0 -z-10 rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)]"
                          transition={{ type: "spring", stiffness: 380, damping: 32 }}
                        />
                      )}
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>

            {/* Actions group with shrink-0 protection */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {/* Theme toggle */}
              <ThemeSwitch />

              {/* Notification bell (regular users only) */}
              {!isJudge && !isVolunteer && user && <NotificationBell />}

              {/* Shopping bag cart button (regular users only) */}
              {!isJudge && !isVolunteer && (
                <button
                  data-cart-target
                  onClick={() => openCart(true)}
                  aria-label={`Open cart${count ? `, ${count} items` : ""}`}
                  className="relative grid size-9 sm:size-10 cursor-pointer place-items-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)] transition-all duration-300 hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                >
                  <ShoppingBag className="size-4 sm:size-[18px]" aria-hidden />
                  {count > 0 && (
                    <span className="absolute -right-1 -top-1 grid min-h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10px] font-bold text-[var(--on-accent)]" style={{ background: "var(--grad-brand)" }}>
                      <span aria-hidden>{count}</span>
                      <span role="status" aria-atomic="true" className="sr-only">
                        {count} item{count === 1 ? "" : "s"} in cart
                      </span>
                    </span>
                  )}
                </button>
              )}

              {/* User Account Menu / Login Button */}
              {user ? (
                <div ref={userDropdownRef} className="relative hidden md:block">
                  <button
                    onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                    aria-expanded={userDropdownOpen}
                    aria-label="User account menu"
                    className={cn(
                      "flex size-9 sm:size-10 items-center justify-center rounded-full border bg-[var(--surface)] transition-all duration-300 cursor-pointer overflow-hidden",
                      userDropdownOpen ? "border-[var(--accent)] ring-2 ring-[var(--accent)]/30" : "border-[var(--border)] hover:border-[var(--border-strong)]"
                    )}
                  >
                    {isJudge ? (
                      <Gavel className="size-4 text-[var(--accent)]" />
                    ) : isVolunteer ? (
                      <ScanLine className="size-4 text-cyan-400" />
                    ) : user.profile_photo ? (
                      <img src={user.profile_photo} alt={user.name || "User"} className="size-full object-cover" />
                    ) : (
                      <span className="font-display text-xs font-bold text-[var(--accent)]">
                        {(user.name || user.email || "U")[0].toUpperCase()}
                      </span>
                    )}
                  </button>

                  {/* Dropdown Menu */}
                  <AnimatePresence>
                    {userDropdownOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.96 }}
                        transition={{ duration: 0.2 }}
                        className="absolute right-0 top-full mt-2 w-56 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-2xl z-50 backdrop-blur-xl"
                      >
                        {isJudge ? (
                          <>
                            <div className="border-b border-[var(--border)] px-3 py-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <p className="truncate text-xs font-bold text-[var(--fg)]">{user.full_name || user.name || "Official Judge"}</p>
                                <span className="rounded-md bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-[var(--accent)]">
                                  Judge
                                </span>
                              </div>
                              <p className="truncate font-mono text-[11px] text-[var(--fg-subtle)]">{user.email}</p>
                            </div>

                            <div className="py-1.5">
                              <Link
                                href="/judge"
                                onClick={() => setUserDropdownOpen(false)}
                                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface-2)] transition-colors"
                              >
                                <Gavel className="size-4 text-[var(--accent)]" /> Judges Scoring Portal
                              </Link>
                              <Link
                                href="/competitions"
                                onClick={() => setUserDropdownOpen(false)}
                                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface-2)] transition-colors"
                              >
                                <Award className="size-4 text-[var(--accent)]" /> Assigned Competitions
                              </Link>
                              <Link
                                href="/leaderboard"
                                onClick={() => setUserDropdownOpen(false)}
                                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface-2)] transition-colors"
                              >
                                <Trophy className="size-4 text-[var(--accent)]" /> Live Leaderboard
                              </Link>
                            </div>
                          </>
                        ) : isVolunteer ? (
                          <>
                            <div className="border-b border-[var(--border)] px-3 py-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <p className="truncate text-xs font-bold text-[var(--fg)]">{user.full_name || user.name || "Event Volunteer"}</p>
                                <span className="rounded-md bg-cyan-500/15 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                                  Volunteer
                                </span>
                              </div>
                              <p className="truncate font-mono text-[11px] text-[var(--fg-subtle)]">{user.email}</p>
                            </div>

                            <div className="py-1.5">
                              <Link
                                href="/volunteer"
                                onClick={() => setUserDropdownOpen(false)}
                                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface-2)] transition-colors"
                              >
                                <ScanLine className="size-4 text-cyan-700 dark:text-cyan-400" /> Ticket Scanner Terminal
                              </Link>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="border-b border-[var(--border)] px-3 py-2.5">
                              <p className="truncate text-xs font-bold text-[var(--fg)] flex items-center gap-1.5">
                                <span className="truncate">{user.name || "Valued Artist"}</span>
                                {(user.is_verified || user.verified_badge) && <VerifiedBadge size="xs" />}
                              </p>
                              <p className="truncate font-mono text-[11px] text-[var(--fg-subtle)]">{user.email}</p>
                            </div>

                            <div className="py-1.5">
                              <Link
                                href="/dashboard"
                                onClick={() => setUserDropdownOpen(false)}
                                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface-2)] transition-colors"
                              >
                                <LayoutDashboard className="size-4 text-[var(--accent)]" /> Dashboard
                              </Link>
                              <Link
                                href="/dashboard?tab=orders"
                                onClick={() => setUserDropdownOpen(false)}
                                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface-2)] transition-colors"
                              >
                                <Package className="size-4 text-[var(--accent)]" /> My Orders & Tracking
                              </Link>
                              <Link
                                href="/dashboard?tab=vip"
                                onClick={() => setUserDropdownOpen(false)}
                                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface-2)] transition-colors"
                              >
                                <Crown className="size-4 text-[var(--accent)]" /> VIP Passes
                              </Link>
                              <Link
                                href="/dashboard?tab=certificates"
                                onClick={() => setUserDropdownOpen(false)}
                                className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface-2)] transition-colors"
                              >
                                <Award className="size-4 text-[var(--accent)]" /> Certificates
                              </Link>
                            </div>
                          </>
                        )}

                        <div className="border-t border-[var(--border)] pt-1.5">
                          <button
                            onClick={handleSignOut}
                            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                          >
                            <LogOut className="size-4" /> Sign Out
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <Link
                  href="/login"
                  aria-label="Sign in"
                  title="Sign in"
                  className="hidden size-9 sm:size-10 cursor-pointer place-items-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--fg)] md:grid"
                >
                  <User className="size-4 sm:size-[18px]" aria-hidden />
                </Link>
              )}

              {/* Role-aware primary action button */}
              {isJudge ? (
                <Magnetic className="hidden sm:block shrink-0">
                  <Button href="/judge" size="sm" className="px-4 text-[12.5px] tracking-wider shrink-0">
                    <Gavel className="size-3.5" aria-hidden /> Scoring Portal
                  </Button>
                </Magnetic>
              ) : isVolunteer ? (
                <Magnetic className="hidden sm:block shrink-0">
                  <Button href="/volunteer" size="sm" className="px-4 text-[12.5px] tracking-wider shrink-0">
                    <ScanLine className="size-3.5" aria-hidden /> Scanner Terminal
                  </Button>
                </Magnetic>
              ) : (
                <div className="hidden sm:flex items-center gap-1.5 md:gap-2 shrink-0">
                  <Magnetic className="shrink-0">
                    <Button
                      href="/competitions"
                      variant="rose"
                      size="sm"
                      className="px-3 sm:px-3.5 text-[11.5px] sm:text-[12px] tracking-wider shrink-0"
                    >
                      <Trophy className="size-3.5 text-amber-200" aria-hidden /> Competitions
                    </Button>
                  </Magnetic>

                  <Magnetic className="shrink-0">
                    <Button
                      href="/events"
                      size="sm"
                      className="px-3 sm:px-3.5 text-[11.5px] sm:text-[12px] tracking-wider shrink-0"
                    >
                      <Ticket className="size-3.5" aria-hidden /> Tickets
                    </Button>
                  </Magnetic>
                </div>
              )}

              {/* Hamburger button for screens below xl */}
              <button
                onClick={() => setOpen(true)}
                aria-label="Open menu"
                aria-expanded={open}
                className="grid size-9 sm:size-10 cursor-pointer place-items-center rounded-full border border-[var(--border)] bg-[var(--surface)] xl:hidden shrink-0"
              >
                <Menu className="size-4 sm:size-[18px]" aria-hidden />
              </button>
            </div>
          </nav>
        </div>
      </header>

      {/* Mobile overlay menu (cleanly active on xl:hidden) */}
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-[99995] xl:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="absolute inset-0 bg-[var(--scrim)] backdrop-blur-2xl" onClick={() => setOpen(false)} />
            <motion.div
              className="absolute inset-y-0 right-0 flex w-full max-w-sm flex-col gap-8 overflow-y-auto border-l border-[var(--border)] bg-[var(--bg-elevated)] px-7 pb-[max(5rem,calc(env(safe-area-inset-bottom)+2rem))] pt-[max(1.5rem,env(safe-area-inset-top))]"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="flex items-center justify-between">
                <BrandLogo
                  src={logoSrc}
                  alt={brandName}
                  imgClassName="h-9 w-auto object-contain"
                />
                <button
                  onClick={() => setOpen(false)}
                  aria-label="Close menu"
                  className="grid size-11 cursor-pointer place-items-center rounded-full border border-[var(--border)]"
                >
                  <X className="size-5" aria-hidden />
                </button>
              </div>

              <ul className="flex flex-col gap-1">
                {mobileNav.map((item, i) => (
                  <motion.li
                    key={item.href}
                    initial={{ opacity: 0, x: 30 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.08 + i * 0.05, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className="flex min-h-[56px] items-center justify-between border-b border-[var(--border)] font-display text-2xl sm:text-3xl font-bold tracking-tight transition-colors hover:text-[var(--accent)]"
                    >
                      {item.label}
                      <span className="font-mono text-[11px] text-[var(--fg-subtle)]">0{i + 1}</span>
                    </Link>
                  </motion.li>
                ))}
              </ul>

              <div className="mt-auto flex flex-col gap-3">
                {isJudge ? (
                  <>
                    <Button href="/judge" size="lg" className="w-full">
                      <Gavel className="size-4" aria-hidden /> Open Scoring Portal
                    </Button>
                    <Button onClick={handleSignOut} variant="ghost" size="lg" className="w-full">
                      <LogOut className="size-4" aria-hidden /> Log out
                    </Button>
                  </>
                ) : isVolunteer ? (
                  <>
                    <Button href="/volunteer" size="lg" className="w-full">
                      <ScanLine className="size-4" aria-hidden /> Open Scanner Terminal
                    </Button>
                    <Button onClick={handleSignOut} variant="ghost" size="lg" className="w-full">
                      <LogOut className="size-4" aria-hidden /> Log out
                    </Button>
                  </>
                ) : user ? (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <Button href="/competitions" variant="rose" size="md" className="w-full text-xs">
                        <Trophy className="size-3.5 text-amber-200" aria-hidden /> Competitions
                      </Button>
                      <Button href="/events" size="md" className="w-full text-xs">
                        <Ticket className="size-3.5" aria-hidden /> Tickets
                      </Button>
                    </div>
                    <Button href="/dashboard" variant="outline" size="lg" className="w-full">
                      <LayoutDashboard className="size-4" aria-hidden /> Dashboard
                    </Button>
                  </>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <Button href="/competitions" variant="rose" size="md" className="w-full text-xs">
                        <Trophy className="size-3.5 text-amber-200" aria-hidden /> Competitions
                      </Button>
                      <Button href="/events" size="md" className="w-full text-xs">
                        <Ticket className="size-3.5" aria-hidden /> Tickets
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Button href="/login" variant="outline" size="md" className="w-full">Sign in</Button>
                      <Button href="/register" size="md" className="w-full">Register</Button>
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
