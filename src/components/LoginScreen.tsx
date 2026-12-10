"use client";

import { useState } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from "firebase/auth";
import { Camera, Eye, EyeOff, Flame, Loader2, Mic, Sparkles } from "lucide-react";
import { getFirebaseServices } from "@/lib/firebase/client";
import { ensureFirebaseProfile } from "@/lib/firebase/data";
import {
  formatAuthError,
  signInWithGoogleFirebase,
} from "@/lib/firebase/auth-helpers";

interface LoginScreenProps {
  onSuccess: () => void;
}

export function GoogleLogoIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}

export function LoginScreen({ onSuccess }: LoginScreenProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  async function handleGoogleLogin() {
    setGoogleLoading(true);
    setError(null);
    try {
      const outcome = await signInWithGoogleFirebase();
      if (outcome === "signed_in") {
        onSuccess();
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const services = getFirebaseServices();
    if (!services) {
      setError("Firebase is not configured yet.");
      return;
    }

    setLoading(true);
    setError(null);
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
      onSuccess();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-4 py-8 text-zinc-100">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-zinc-950 shadow-xl shadow-amber-500/25">
            <Flame className="h-8 w-8 fill-current" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white">
            ZeroForget
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Tanglish Voice Reminders • Auto-Proof Priority • AI Memory Assistant
          </p>

          <div className="mt-4 flex flex-wrap justify-center gap-2 text-[11px] font-medium text-zinc-300">
            <span className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1">
              <Mic className="h-3 w-3 text-amber-400" />
              Tanglish Voice
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1">
              <Camera className="h-3 w-3 text-emerald-400" />
              Live Photo Proof
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1">
              <Sparkles className="h-3 w-3 text-sky-400" />
              AI App Insights
            </span>
          </div>
        </div>

        <div className="space-y-4 rounded-3xl border border-zinc-800 bg-zinc-900/75 p-6 shadow-2xl">
          {/* Continue with Google */}
          <button
            type="button"
            disabled={googleLoading || loading}
            onClick={() => void handleGoogleLogin()}
            className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-white py-3 text-sm font-bold text-zinc-900 shadow transition hover:bg-zinc-100 disabled:opacity-50"
          >
            {googleLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-zinc-700" />
            ) : (
              <GoogleLogoIcon />
            )}
            Continue with Google
          </button>

          <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-zinc-500">
            <span className="h-px flex-1 bg-zinc-800" />
            or email
            <span className="h-px flex-1 bg-zinc-800" />
          </div>

          <div className="flex rounded-2xl bg-zinc-950 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError(null);
              }}
              className={`flex-1 rounded-xl py-2 transition ${
                mode === "signin"
                  ? "bg-amber-500 text-zinc-950"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
              }}
              className={`flex-1 rounded-xl py-2 transition ${
                mode === "signup"
                  ? "bg-amber-500 text-zinc-950"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === "signup" && (
              <div>
                <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                  Your Name
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Soundarahari"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 py-2.5 pl-3.5 pr-10 text-sm text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-3 text-sm font-extrabold text-zinc-950 shadow-lg shadow-amber-500/20 hover:bg-amber-400 disabled:opacity-50"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "signup"
                ? "Create ZeroForget Account"
                : "Sign In with Email"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
