"use client";

import { useState } from "react";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from "firebase/auth";
import { Camera, Flame, Loader2, Mic, Sparkles } from "lucide-react";
import { getFirebaseServices } from "@/lib/firebase/client";
import { ensureFirebaseProfile } from "@/lib/firebase/data";

interface LoginScreenProps {
  onSuccess: () => void;
}

export function LoginScreen({ onSuccess }: LoginScreenProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-4 py-10 text-zinc-100">
      <div className="w-full max-w-md space-y-6">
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

        <div className="rounded-3xl border border-zinc-800 bg-zinc-900/75 p-6 shadow-2xl">
          <div className="mb-4 flex rounded-2xl bg-zinc-950 p-1 text-xs font-bold">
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
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 py-3 text-sm font-extrabold text-zinc-950 shadow-lg shadow-amber-500/20 hover:bg-amber-400 disabled:opacity-50"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "signup"
                ? "Create ZeroForget Account"
                : "Sign In to ZeroForget"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
