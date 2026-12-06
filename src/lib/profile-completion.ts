/**
 * Shared profile completeness check aligned with backend `check_profile_completion`.
 * Standard users authenticated via Google or Email must complete these 5 fields
 * before entering dashboard, competitions, events, or bookings.
 */
export function isProfileIncomplete(user: any): boolean {
  if (!user || typeof user !== "object") return false;
  const role = String(user.role || "").toUpperCase().trim();
  if (["JUDGE", "ADMIN", "SUPER_ADMIN", "VOLUNTEER"].includes(role)) {
    return false;
  }
  const cleanPhone = String(user.phone_number || "").replace(/\D/g, "");
  const cleanParentPhone = String(user.parent_phone_number || "").replace(/\D/g, "");
  return Boolean(
    user.requires_profile_completion === true ||
      user.is_profile_completed === false ||
      user.profile_completed === false ||
      !String(user.name || "").trim() ||
      cleanPhone.length < 10 ||
      !String(user.date_of_birth || "").trim() ||
      !String(user.address || "").trim() ||
      cleanParentPhone.length < 10
  );
}

export function buildCompleteProfilePath(nextPath?: string | null): string {
  if (
    nextPath &&
    nextPath.startsWith("/") &&
    !nextPath.startsWith("/login") &&
    !nextPath.startsWith("/register") &&
    !nextPath.startsWith("/complete-profile") &&
    nextPath !== "/dashboard"
  ) {
    return `/complete-profile?next=${encodeURIComponent(nextPath)}`;
  }
  return "/complete-profile";
}
