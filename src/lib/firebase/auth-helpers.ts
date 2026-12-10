"use client";

import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
} from "firebase/auth";
import { getFirebaseServices } from "@/lib/firebase/client";
import { ensureFirebaseProfile } from "@/lib/firebase/data";

export function formatAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("auth/invalid-credential") || msg.includes("auth/wrong-password")) {
    return "Incorrect email or password. Try again or use Google Sign-In.";
  }
  if (msg.includes("auth/email-already-in-use")) {
    return "An account with this email already exists — switch to Sign In.";
  }
  if (msg.includes("auth/weak-password")) {
    return "Password must be at least 6 characters.";
  }
  if (msg.includes("auth/popup-closed-by-user") || msg.includes("auth/cancelled-popup-request")) {
    return "Google sign-in popup was closed before completing.";
  }
  if (msg.includes("auth/unauthorized-domain")) {
    return "This domain is not authorized in Firebase Auth settings.";
  }
  return msg || "Authentication failed. Please try again.";
}

export async function signInWithGoogleFirebase(): Promise<"signed_in" | "redirecting"> {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error("Firebase is not configured.");
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    const cred = await signInWithPopup(services.auth, provider);
    await ensureFirebaseProfile(services.db, cred.user);
    return "signed_in";
  } catch (err) {
    const code = (err as { code?: string })?.code || "";
    if (
      code === "auth/popup-blocked" ||
      code === "auth/operation-not-supported-in-this-environment"
    ) {
      await signInWithRedirect(services.auth, provider);
      return "redirecting";
    }
    throw err;
  }
}
