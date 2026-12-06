/**
 * Firebase Client SDK — Google Sign-In for Upgrade Talents India
 * Uses environment variables for configuration.
 * Falls back to the project's known config for development.
 */

import * as Sentry from "@sentry/nextjs";
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  initializeAuth,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
  type UserCredential,
} from "firebase/auth";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyBeSPoSBa_zHcfOjlVt7XmjzagohIzN6Wg",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "event-management-4fe6f.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "event-management-4fe6f",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "event-management-4fe6f.firebasestorage.app",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "618767397707",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:618767397707:web:4de0c14cfbbdff8a25aece",
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || "G-0HWGV30ZBJ",
};

const REDIRECT_PENDING_KEY = "uti_google_redirect_pending";

export type GoogleSignInOutcome =
  | { redirected: true }
  | { redirected?: false; idToken: string; email: string; name: string; photo: string | null };

let app: FirebaseApp;
let auth: Auth;
let googleProvider: GoogleAuthProvider;

function ensureFirebase() {
  if (!app) {
    app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    try {
      auth = initializeAuth(app, {
        persistence: [browserLocalPersistence, browserSessionPersistence],
        popupRedirectResolver: browserPopupRedirectResolver,
      });
    } catch {
      auth = getAuth(app);
    }
    googleProvider = new GoogleAuthProvider();
    googleProvider.addScope("email");
    googleProvider.addScope("profile");
    googleProvider.setCustomParameters({ prompt: "select_account" });
  }
  return { app, auth, googleProvider };
}

function shouldFallbackToRedirect(err: any): boolean {
  const code = String(err?.code || "");
  return (
    code === "auth/internal-error" ||
    code === "auth/popup-blocked" ||
    code === "auth/operation-not-supported-in-this-environment"
  );
}

/**
 * Trigger Google Sign-In via Firebase with automatic retry and redirect fallback
 * for mobile browsers that drop cross-origin popup/iframe connections.
 */
export async function signInWithGoogle(): Promise<GoogleSignInOutcome> {
  const { auth, googleProvider } = ensureFirebase();

  const tryPopup = async (): Promise<GoogleSignInOutcome> => {
    const result: UserCredential = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
    const idToken = await result.user.getIdToken();
    return {
      redirected: false,
      idToken,
      email: result.user.email || "",
      name: result.user.displayName || "",
      photo: result.user.photoURL,
    };
  };

  try {
    return await tryPopup();
  } catch (firstErr: any) {
    const firstCode = String(firstErr?.code || "");
    if (firstCode === "auth/popup-closed-by-user" || firstCode === "auth/cancelled-popup-request") {
      throw firstErr;
    }

    Sentry.captureException(firstErr, {
      tags: { firebase_auth_code: firstCode, phase: "google_popup_initial" },
    });

    // Transient mobile Chrome / slow-network auth/internal-error often succeeds after clearing stale state & retrying once.
    if (firstCode === "auth/internal-error") {
      try {
        await signOut(auth).catch(() => {});
        await new Promise((r) => setTimeout(r, 350));
        return await tryPopup();
      } catch (retryErr: any) {
        const retryCode = String(retryErr?.code || "");
        if (retryCode === "auth/popup-closed-by-user" || retryCode === "auth/cancelled-popup-request") {
          throw retryErr;
        }
        Sentry.captureException(retryErr, {
          tags: { firebase_auth_code: retryCode, phase: "google_popup_retry" },
        });
        if (!shouldFallbackToRedirect(retryErr)) {
          throw retryErr;
        }
      }
    } else if (!shouldFallbackToRedirect(firstErr)) {
      throw firstErr;
    }

    // Fallback to full-page redirect when popups/iframes fail on strict mobile browsers
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem(REDIRECT_PENDING_KEY, "1");
      } catch {}
    }
    await signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
    return { redirected: true };
  }
}

/**
 * Resolve any pending Google Sign-In redirect result when returning to /login or /register.
 */
export async function completeGoogleRedirectResult(): Promise<{
  idToken: string;
  email: string;
  name: string;
  photo: string | null;
} | null> {
  if (typeof window === "undefined") return null;
  let hadPending = false;
  try {
    hadPending = window.sessionStorage.getItem(REDIRECT_PENDING_KEY) === "1";
    window.sessionStorage.removeItem(REDIRECT_PENDING_KEY);
  } catch {}

  try {
    const { auth } = ensureFirebase();
    const result = await getRedirectResult(auth, browserPopupRedirectResolver);
    if (!result?.user) return null;
    const idToken = await result.user.getIdToken();
    return {
      idToken,
      email: result.user.email || "",
      name: result.user.displayName || "",
      photo: result.user.photoURL,
    };
  } catch (err: any) {
    if (hadPending) {
      Sentry.captureException(err, {
        tags: { firebase_auth_code: String(err?.code || ""), phase: "google_redirect_result" },
      });
    }
    throw err;
  }
}

export function formatFirebaseAuthError(err: any, fallback = "Google sign-in failed. Please try again."): string {
  const code = String(err?.code || "");
  if (code === "auth/internal-error") {
    return "Google Sign-In could not connect in this browser (network/popup issue). Please try again, open in Chrome browser, or sign in using your Email & Password below.";
  }
  if (code === "auth/network-request-failed") {
    return "Network connection error while contacting Google. Check your internet connection and try again.";
  }
  if (code === "auth/popup-blocked") {
    return "Popup was blocked by your browser. Allow popups for this site or sign in using Email & Password below.";
  }
  if (code === "auth/unauthorized-domain") {
    return "This domain is not authorized for Google Sign-In. Please open www.upgradetalentsindia.in or sign in with Email & Password.";
  }
  if (err && typeof err === "object" && code.startsWith("auth/")) {
    Sentry.captureException(err, { tags: { firebase_auth_code: code, phase: "google_auth_terminal" } });
  }
  return err?.message || fallback;
}

/**
 * Sign out from Firebase Auth to completely clear any Google session.
 */
export async function signOutFirebase(): Promise<void> {
  try {
    const { auth } = ensureFirebase();
    if (auth) {
      await signOut(auth);
    }
  } catch {}
}
