"use client";

import { useState } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "firebase/auth";
import {
  BellRing,
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  LogOut,
  Sparkles,
  X,
} from "lucide-react";
import { getFirebaseServices } from "@/lib/firebase/client";
import { ensureFirebaseProfile } from "@/lib/firebase/data";
import {
  formatAuthError,
  signInWithGoogleFirebase,
} from "@/lib/firebase/auth-helpers";
import { GoogleLogoIcon } from "@/components/LoginScreen";

interface AuthAndSetupModalProps {
  open: boolean;
  firebaseConfigured: boolean;
  geminiConfigured: boolean;
  isSignedIn: boolean;
  userEmail?: string | null;
  onClose: () => void;
  onAuthChanged: () => void;
  onTestAlarm: () => void;
}

export function AuthAndSetupModal({
  open,
  firebaseConfigured,
  geminiConfigured,
  isSignedIn,
  userEmail,
  onClose,
  onAuthChanged,
  onTestAlarm,
}: AuthAndSetupModalProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  async function handleGoogle() {
    setLoading(true);
    setMessage(null);
    try {
      const outcome = await signInWithGoogleFirebase();
      if (outcome === "signed_in") {
        onAuthChanged();
        onClose();
      }
    } catch (err) {
      setMessage(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const services = getFirebaseServices();
    if (!services) return;

    setLoading(true);
    setMessage(null);
    try {
      if (mode === "signup") {
        const cred = await createUserWithEmailAndPassword(
          services.auth,
          email.trim(),
          password
        );
        const name = displayName.trim() || email.split("@")[0];
        await updateProfile(cred.user, { displayName: name });
        await ensureFirebaseProfile(services.db, cred.user, name);
      } else {
        const cred = await signInWithEmailAndPassword(
          services.auth,
          email.trim(),
          password
        );
        await ensureFirebaseProfile(services.db, cred.user);
      }
      onAuthChanged();
      onClose();
    } catch (err) {
      setMessage(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    const services = getFirebaseServices();
    if (!services) return;
    await signOut(services.auth);
    onAuthChanged();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-zinc-800 bg-zinc-950 p-5 text-white shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flame className="h-5 w-5 text-amber-400" />
            <h2 className="text-base font-bold">Account &amp; Diagnostics</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-2">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-3">
            <p className="flex items-center gap-1.5 text-xs font-bold">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              Gemini Voice AI
            </p>
            <p
              className={`mt-1 text-[11px] font-medium ${
                geminiConfigured ? "text-emerald-400" : "text-amber-300"
              }`}
            >
              {geminiConfigured ? "Connected ✓" : "Offline Parser Active"}
            </p>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-3">
            <p className="flex items-center gap-1.5 text-xs font-bold">
              <Flame className="h-3.5 w-3.5 text-orange-400" />
              Firebase Cloud
            </p>
            <p
              className={`mt-1 text-[11px] font-medium ${
                firebaseConfigured ? "text-emerald-400" : "text-amber-300"
              }`}
            >
              {firebaseConfigured ? "Connected ✓" : "Local Mode"}
            </p>
          </div>
        </div>

        {/* Test Intense Alarm + Camera right inside Account diagnostics */}
        <button
          type="button"
          onClick={() => {
            onClose();
            onTestAlarm();
          }}
          className="mb-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/40 bg-rose-500/15 py-2.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25"
        >
          <BellRing className="h-4 w-4 text-rose-400" />
          Test Intense Siren + Live Camera Proof
        </button>

        {firebaseConfigured ? (
          isSignedIn ? (
            <div className="space-y-3 rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Signed in as {userEmail}
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-900 py-2.5 text-xs font-bold text-zinc-200 hover:bg-zinc-800"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleGoogle()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-xs font-bold text-zinc-900 hover:bg-zinc-100 disabled:opacity-50"
              >
                <GoogleLogoIcon />
                Continue with Google
              </button>

              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="flex rounded-xl bg-zinc-900 p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setMode("signin")}
                    className={`flex-1 rounded-lg py-1.5 ${
                      mode === "signin"
                        ? "bg-amber-500 text-zinc-950"
                        : "text-zinc-400"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("signup")}
                    className={`flex-1 rounded-lg py-1.5 ${
                      mode === "signup"
                        ? "bg-amber-500 text-zinc-950"
                        : "text-zinc-400"
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                {mode === "signup" && (
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Display Name (e.g. Soundarahari)"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-xs text-white"
                  />
                )}

                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-xs text-white"
                />

                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password (min 6 chars)"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 pl-3 pr-9 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                {message && (
                  <p className="rounded-xl bg-zinc-900 px-3 py-2 text-xs text-amber-300">
                    {message}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  {loading
                    ? "Connecting..."
                    : mode === "signup"
                      ? "Create Firebase Account"
                      : "Sign In"}
                </button>
              </form>
            </div>
          )
        ) : (
          <div className="space-y-2.5 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 text-xs text-zinc-300">
            <p className="flex items-center gap-1.5 font-bold text-white">
              <KeyRound className="h-4 w-4 text-amber-400" />
              Enable Firebase Multi-User Sync &amp; Gemini Voice
            </p>
            <p className="text-[11px] text-zinc-400">
              Add your Firebase &amp; Gemini keys to <code>.env.local</code> and
              restart the dev server.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
