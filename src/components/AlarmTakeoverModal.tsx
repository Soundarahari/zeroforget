"use client";

import { useEffect } from "react";
import {
  BellRing,
  Camera,
  CheckCircle2,
  Clock,
  Users,
  Volume2,
} from "lucide-react";
import type { ReminderItem, UserProfile } from "@/types/zeroforget";
import { playAlarmChime, speakReminderAloud } from "@/lib/audio-alarm";

interface AlarmTakeoverModalProps {
  reminder: ReminderItem | null;
  buddy?: UserProfile;
  onSnooze: (reminder: ReminderItem, minutes: number) => void;
  onComplete: (reminder: ReminderItem) => void;
  onEscalate: (reminder: ReminderItem) => void;
}

export function AlarmTakeoverModal({
  reminder,
  buddy,
  onSnooze,
  onComplete,
  onEscalate,
}: AlarmTakeoverModalProps) {
  useEffect(() => {
    if (!reminder) return;
    playAlarmChime();
    speakReminderAloud(
      `ZeroForget alert! ${reminder.title}. ${
        reminder.require_photo_proof ? "Live photo proof is required." : ""
      }`
    );
  }, [reminder]);

  if (!reminder) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-gradient-to-b from-amber-950 via-zinc-950 to-black p-6 text-white">
      <div className="mx-auto flex w-full max-w-md items-center justify-between pt-2">
        <span className="inline-flex items-center gap-2 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-semibold text-amber-300 ring-1 ring-amber-400/40">
          <BellRing className="h-3.5 w-3.5 animate-bounce" />
          ZEROFORGET TALKBACK ALARM
        </span>
        <button
          type="button"
          onClick={() => {
            playAlarmChime();
            speakReminderAloud(reminder.title);
          }}
          className="inline-flex items-center gap-1 rounded-full bg-zinc-800 px-3 py-1 text-xs text-zinc-200 hover:bg-zinc-700"
        >
          <Volume2 className="h-3.5 w-3.5" />
          Repeat Voice
        </button>
      </div>

      <div className="mx-auto my-auto flex w-full max-w-md flex-col items-center text-center">
        <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-3xl bg-amber-500 text-zinc-950 shadow-lg shadow-amber-500/30">
          {reminder.require_photo_proof ? (
            <Camera className="h-10 w-10" />
          ) : (
            <BellRing className="h-10 w-10" />
          )}
        </div>

        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-amber-400">
          {reminder.context_tag} • Snoozed {reminder.snooze_count}x
        </p>

        <h2 className="text-2xl font-bold leading-snug text-white sm:text-3xl">
          {reminder.title}
        </h2>

        {reminder.raw_transcript && (
          <p className="mt-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 px-4 py-2.5 text-sm italic text-zinc-300">
            &ldquo;{reminder.raw_transcript}&rdquo;
          </p>
        )}

        {reminder.require_photo_proof && (
          <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-300">
            <Camera className="h-3.5 w-3.5" />
            Live Photo Proof required to mark Completed
          </p>
        )}

        {buddy && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
            <Users className="h-4 w-4 text-rose-400" />
            <span>
              Escalation Buddy: <strong>{buddy.display_name}</strong> gets
              alerted if ignored!
            </span>
          </div>
        )}
      </div>

      {/* Strictly Two Core Choices: Snooze or Completed */}
      <div className="mx-auto w-full max-w-md space-y-3 pb-4">
        <button
          type="button"
          onClick={() => onComplete(reminder)}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-4 text-base font-bold text-zinc-950 shadow-lg shadow-emerald-500/25 hover:bg-emerald-400"
        >
          {reminder.require_photo_proof ? (
            <Camera className="h-5 w-5" />
          ) : (
            <CheckCircle2 className="h-5 w-5" />
          )}
          {reminder.require_photo_proof
            ? "Completed (Snap Live Proof)"
            : "Completed"}
        </button>

        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/90 p-3">
          <div className="mb-2 flex items-center justify-center gap-1.5 text-xs font-semibold text-zinc-400">
            <Clock className="h-3.5 w-3.5 text-amber-400" />
            Snooze
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[
              { label: "+5m", mins: 5 },
              { label: "+15m", mins: 15 },
              { label: "+1h", mins: 60 },
              { label: "+3h", mins: 180 },
            ].map((opt) => (
              <button
                key={opt.mins}
                type="button"
                onClick={() => onSnooze(reminder, opt.mins)}
                className="rounded-xl bg-zinc-800 py-2.5 text-xs font-semibold text-zinc-100 hover:bg-amber-500 hover:text-zinc-950"
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {buddy && !reminder.escalated_at && (
          <button
            type="button"
            onClick={() => onEscalate(reminder)}
            className="w-full py-1.5 text-center text-xs text-rose-300 underline-offset-2 hover:underline"
          >
            Alert {buddy.display_name} now so I don&apos;t forget
          </button>
        )}
      </div>
    </div>
  );
}
