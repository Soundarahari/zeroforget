"use client";

import { useState } from "react";
import {
  BellRing,
  CalendarClock,
  Camera,
  CheckCircle2,
  Clock,
  Flame,
  MapPin,
  Repeat,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
} from "lucide-react";
import { downloadReminderAlarmIcs } from "@/lib/weekly-wakeup";
import type {
  ContextTag,
  PriorityLevel,
  RecurrenceRule,
  ReminderItem,
  UserProfile,
} from "@/types/zeroforget";

interface RemindersTabProps {
  currentUserId: string;
  reminders: ReminderItem[];
  friends: UserProfile[];
  onSnooze: (reminder: ReminderItem, minutes: number) => void;
  onComplete: (reminder: ReminderItem) => void;
  onTriggerAlarm: (reminder: ReminderItem) => void;
  onEscalate: (reminder: ReminderItem) => void;
  onQuickPreset: (preset: {
    title: string;
    recurrence: RecurrenceRule;
    priority: PriorityLevel;
    daysAhead: number;
  }) => void;
}

const CONTEXT_FILTERS: Array<"All" | ContextTag> = [
  "All",
  "Leaving Home",
  "Outside / Store",
  "At Work",
  "Home",
];

function formatRelativeDue(iso: string): { label: string; overdue: boolean } {
  const diffMs = new Date(iso).getTime() - Date.now();
  const absMins = Math.round(Math.abs(diffMs) / 60000);
  if (diffMs <= 5000) {
    if (absMins < 2) return { label: "DUE NOW!", overdue: true };
    if (absMins < 60) return { label: `${absMins}m overdue`, overdue: true };
    return {
      label: `${Math.round(absMins / 60)}h overdue`,
      overdue: true,
    };
  }
  if (absMins < 60) return { label: `In ${Math.max(1, absMins)}m`, overdue: false };
  const hrs = Math.round(absMins / 60);
  if (hrs < 24) return { label: `In ${hrs}h`, overdue: false };
  return {
    label: new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }),
    overdue: false,
  };
}

export function RemindersTab({
  currentUserId,
  reminders,
  friends,
  onSnooze,
  onComplete,
  onTriggerAlarm,
  onEscalate,
  onQuickPreset,
}: RemindersTabProps) {
  const [contextFilter, setContextFilter] = useState<"All" | ContextTag>("All");
  const [snoozeOpenId, setSnoozeOpenId] = useState<string | null>(null);

  const findFriend = (id?: string | null) =>
    friends.find((f) => f.id === id);

  const activeReminders = reminders
    .filter((r) => r.status !== "completed")
    .filter((r) =>
      contextFilter === "All" ? true : r.context_tag === contextFilter
    )
    .sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at));

  const completedProofs = reminders
    .filter((r) => r.status === "completed")
    .sort(
      (a, b) =>
        Date.parse(b.completed_at || b.created_at) -
        Date.parse(a.completed_at || a.created_at)
    )
    .slice(0, 6);

  return (
    <div className="space-y-5">
      {/* Context Tag Filters */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {CONTEXT_FILTERS.map((tag) => {
          const active = contextFilter === tag;
          return (
            <button
              key={tag}
              type="button"
              onClick={() => setContextFilter(tag)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? "bg-amber-500 text-zinc-950"
                  : "border border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700"
              }`}
            >
              {tag !== "All" && <MapPin className="h-3 w-3" />}
              {tag}
            </button>
          );
        })}
      </div>

      {/* Quick Weekly & Monthly Presets */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() =>
            onQuickPreset({
              title: "AI Credit Weekly Limit Renewal Check",
              recurrence: "weekly",
              priority: "medium",
              daysAhead: 7,
            })
          }
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/20"
        >
          <Sparkles className="h-3.5 w-3.5" />
          + Weekly AI Credit Renewal
        </button>

        <button
          type="button"
          onClick={() =>
            onQuickPreset({
              title: "Monthly Mobile Recharge & Bill Due",
              recurrence: "monthly",
              priority: "high",
              daysAhead: 28,
            })
          }
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/20"
        >
          <Smartphone className="h-3.5 w-3.5" />
          + Monthly Recharge Due
        </button>

        <button
          type="button"
          onClick={() =>
            onQuickPreset({
              title: "Weekly WebApp Wake-Up & Sync Review",
              recurrence: "weekly",
              priority: "medium",
              daysAhead: 7,
            })
          }
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
        >
          <CalendarClock className="h-3.5 w-3.5" />
          + Weekly App Wake-Up
        </button>
      </div>

      {/* Active Reminders */}
      <div className="space-y-3">
        {activeReminders.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-zinc-800 bg-zinc-900/40 p-8 text-center">
            <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-emerald-400" />
            <p className="text-sm font-semibold text-white">
              Zero pending reminders
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Tap &ldquo;Speak Tanglish / Add&rdquo; below or pick a Weekly /
              Monthly quick template above.
            </p>
          </div>
        ) : (
          activeReminders.map((rem) => {
            const due = formatRelativeDue(rem.due_at);
            const buddy = findFriend(rem.escalation_buddy_id);
            const assignee = findFriend(rem.assignee_id);
            const isAssignedToFriend =
              rem.assignee_id !== currentUserId && Boolean(assignee);

            return (
              <div
                key={rem.id}
                className={`rounded-3xl border p-4 transition ${
                  due.overdue
                    ? "border-amber-500/50 bg-gradient-to-br from-amber-950/35 to-zinc-950"
                    : "border-zinc-800 bg-zinc-900/75"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          due.overdue
                            ? "bg-rose-500/20 text-rose-300"
                            : "bg-zinc-800 text-zinc-300"
                        }`}
                      >
                        <Clock className="h-3 w-3" />
                        {due.label}
                      </span>

                      {rem.recurrence && rem.recurrence !== "once" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold capitalize text-sky-300">
                          <Repeat className="h-3 w-3" />
                          {rem.recurrence}
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1 rounded-full bg-zinc-800/80 px-2.5 py-0.5 text-[11px] text-zinc-300">
                        <MapPin className="h-3 w-3 text-sky-400" />
                        {rem.context_tag}
                      </span>

                      {rem.require_photo_proof && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                          <Camera className="h-3 w-3" />
                          Live Proof
                        </span>
                      )}

                      {rem.nag_level === "critical" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                          <Flame className="h-3 w-3" />
                          High
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-white">
                      {rem.title}
                    </h3>

                    {rem.raw_transcript && (
                      <p className="text-xs italic text-zinc-400">
                        &ldquo;{rem.raw_transcript}&rdquo;
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-zinc-400">
                      <span>
                        Due{" "}
                        {new Date(rem.due_at).toLocaleString([], {
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </span>
                      {isAssignedToFriend && assignee && (
                        <span className="text-sky-300">
                          Assigned to <strong>{assignee.display_name}</strong>
                        </span>
                      )}
                      {buddy && (
                        <span className="inline-flex items-center gap-1 text-rose-300">
                          <Users className="h-3 w-3" />
                          Buddy: {buddy.display_name}
                          {rem.escalated_at ? " (Alerted!)" : ""}
                        </span>
                      )}
                      {rem.snooze_count > 0 && (
                        <span className="text-amber-300">
                          Snoozed {rem.snooze_count}x
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => onTriggerAlarm(rem)}
                      title="Open Intense Alarm Now"
                      className="rounded-xl border border-amber-500/40 bg-amber-500/15 p-2 text-amber-300 hover:bg-amber-500/25"
                    >
                      <BellRing className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadReminderAlarmIcs(
                          rem,
                          typeof window !== "undefined"
                            ? window.location.origin
                            : "https://zeroforget.vercel.app"
                        )
                      }
                      title="Add exact-minute OS Phone Alarm (.ics)"
                      className="rounded-xl border border-zinc-700 bg-zinc-800/80 p-2 text-sky-300 hover:bg-zinc-700"
                    >
                      <CalendarClock className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Strictly Two Primary Actions: Snooze or Completed */}
                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSnoozeOpenId((id) => (id === rem.id ? null : rem.id))
                    }
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-zinc-700 bg-zinc-800/90 py-2.5 text-xs font-bold text-zinc-100 hover:border-amber-500/60 hover:text-amber-300"
                  >
                    <Clock className="h-3.5 w-3.5" />
                    Snooze
                  </button>

                  <button
                    type="button"
                    onClick={() => onComplete(rem)}
                    className="flex flex-[1.5] items-center justify-center gap-1.5 rounded-2xl bg-emerald-500 py-2.5 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
                  >
                    {rem.require_photo_proof ? (
                      <Camera className="h-3.5 w-3.5" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    {rem.require_photo_proof
                      ? "Completed (Snap Proof)"
                      : "Completed"}
                  </button>
                </div>

                {snoozeOpenId === rem.id && (
                  <div className="mt-2.5 flex items-center justify-between gap-2 rounded-2xl border border-zinc-800 bg-zinc-950 p-2">
                    {[
                      { label: "+10m", mins: 10 },
                      { label: "+30m", mins: 30 },
                      { label: "+1h", mins: 60 },
                      { label: "+3h", mins: 180 },
                    ].map((opt) => (
                      <button
                        key={opt.mins}
                        type="button"
                        onClick={() => {
                          onSnooze(rem, opt.mins);
                          setSnoozeOpenId(null);
                        }}
                        className="flex-1 rounded-xl bg-zinc-800 py-2 text-xs font-semibold text-zinc-200 hover:bg-amber-500 hover:text-zinc-950"
                      >
                        {opt.label}
                      </button>
                    ))}
                    {buddy && !reminderHasEscalation(rem) && (
                      <button
                        type="button"
                        onClick={() => {
                          onEscalate(rem);
                          setSnoozeOpenId(null);
                        }}
                        className="rounded-xl bg-rose-500/20 px-2.5 py-2 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/30"
                      >
                        Alert {buddy.display_name}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Proof Archive */}
      {completedProofs.length > 0 && (
        <div className="space-y-2.5 pt-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            Verified Completions
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {completedProofs.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-900/50 p-3"
              >
                {item.proof_photo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.proof_photo_url}
                    alt={item.title}
                    className="h-14 w-14 shrink-0 rounded-xl object-cover ring-1 ring-emerald-500/40"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                    <CheckCircle2 className="h-6 w-6" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-zinc-100">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-400">
                    Done{" "}
                    {item.completed_at
                      ? new Date(item.completed_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "recently"}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function reminderHasEscalation(rem: ReminderItem): boolean {
  return Boolean(rem.escalated_at);
}
