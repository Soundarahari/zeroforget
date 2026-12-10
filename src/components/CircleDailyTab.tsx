"use client";

import { useState } from "react";
import {
  Bell,
  BellRing,
  CalendarClock,
  Camera,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  MessageCircle,
  Plus,
  Repeat,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import type {
  DailyCheckItem,
  NudgeItem,
  PriorityLevel,
  RecurrenceRule,
  ReminderItem,
  RitualSlot,
  UserProfile,
} from "@/types/zeroforget";
import { todayDateString } from "@/lib/zeroforget-data";
import {
  downloadReminderAlarmIcs,
  downloadWeeklyWakeupIcs,
} from "@/lib/weekly-wakeup";

interface CircleDailyTabProps {
  profile: UserProfile;
  friends: UserProfile[];
  dailyChecks: DailyCheckItem[];
  recurringReminders: ReminderItem[];
  nudges: NudgeItem[];
  nowMs: number;
  onCompleteDailyCheck: (item: DailyCheckItem) => void;
  onAddDailyCheck: (item: {
    title: string;
    ritual_slot: RitualSlot;
    require_photo_proof: boolean;
  }) => void;
  onSnoozeRecurring: (reminder: ReminderItem, minutes: number) => void;
  onCompleteRecurring: (reminder: ReminderItem) => void;
  onDeleteRecurring: (id: string) => void;
  onDeleteDailyCheck: (id: string) => void;
  onTriggerAlarm: (reminder: ReminderItem) => void;
  onQuickPreset: (preset: {
    title: string;
    recurrence: RecurrenceRule;
    priority: PriorityLevel;
    daysAhead: number;
  }) => void;
  onLinkFriend: (code: string) => Promise<string | null>;
  onSendNudge: (friend: UserProfile, message: string) => void;
  onAssignReminderToFriend: (
    friend: UserProfile,
    title: string,
    requireProof: boolean
  ) => void;
}

const RITUAL_LABELS: Record<RitualSlot, string> = {
  morning: "Morning Check",
  leaving_home: "Leaving Home Gate",
  night: "Before Bed Check",
};

export function CircleDailyTab({
  profile,
  friends,
  dailyChecks,
  recurringReminders,
  nudges,
  nowMs,
  onCompleteDailyCheck,
  onAddDailyCheck,
  onSnoozeRecurring,
  onCompleteRecurring,
  onDeleteRecurring,
  onDeleteDailyCheck,
  onTriggerAlarm,
  onQuickPreset,
  onLinkFriend,
  onSendNudge,
  onAssignReminderToFriend,
}: CircleDailyTabProps) {
  const [friendCodeInput, setFriendCodeInput] = useState("");
  const [linkStatus, setLinkStatus] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [newCheckTitle, setNewCheckTitle] = useState("");
  const [newCheckSlot, setNewCheckSlot] = useState<RitualSlot>("leaving_home");
  const [newCheckProof, setNewCheckProof] = useState(true);

  const [assignFriendId, setAssignFriendId] = useState(friends[0]?.id ?? "");
  const [assignTaskTitle, setAssignTaskTitle] = useState("");
  const [assignProof, setAssignProof] = useState(true);

  const today = todayDateString();

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(profile.friend_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  }

  async function handleLinkSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!friendCodeInput.trim()) return;
    const err = await onLinkFriend(friendCodeInput.trim().toUpperCase());
    if (err) {
      setLinkStatus(err);
    } else {
      setLinkStatus("Friend linked to your Circle!");
      setFriendCodeInput("");
    }
  }

  function handleDailySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!newCheckTitle.trim()) return;
    onAddDailyCheck({
      title: newCheckTitle.trim(),
      ritual_slot: newCheckSlot,
      require_photo_proof: newCheckProof,
    });
    setNewCheckTitle("");
  }

  function handleAssignSubmit(e: React.FormEvent) {
    e.preventDefault();
    const target = friends.find((f) => f.id === assignFriendId) || friends[0];
    if (!target || !assignTaskTitle.trim()) return;
    onAssignReminderToFriend(target, assignTaskTitle.trim(), assignProof);
    setAssignTaskTitle("");
  }

  const sortedRecurring = [...recurringReminders].sort(
    (a, b) => Date.parse(a.due_at) - Date.parse(b.due_at)
  );

  return (
    <div className="space-y-6">
      {/* SECTION 1: Weekly & Monthly Recurring Reminders */}
      <section className="space-y-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold text-white">
            <Repeat className="h-4 w-4 text-sky-400" />
            Weekly &amp; Monthly Routines
          </h2>
          <p className="text-xs text-zinc-400">
            AI credit renewals, monthly recharges, bills &amp; recurring cycles
          </p>
        </div>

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

        {sortedRecurring.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/40 p-4 text-center text-xs text-zinc-400">
            No weekly or monthly routines yet. Tap a preset above or speak one!
          </div>
        ) : (
          <div className="space-y-2.5">
            {sortedRecurring.map((rem) => {
              const isDue = nowMs > 0 && Date.parse(rem.due_at) <= nowMs + 5000;
              return (
                <div
                  key={rem.id}
                  className={`rounded-2xl border p-3.5 ${
                    isDue
                      ? "border-amber-500/50 bg-amber-950/25"
                      : "border-zinc-800 bg-zinc-900/75"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-300">
                          <Repeat className="h-3 w-3" />
                          {rem.recurrence}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            isDue
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-zinc-800 text-zinc-300"
                          }`}
                        >
                          {isDue
                            ? "DUE NOW!"
                            : `Next: ${new Date(rem.due_at).toLocaleString([], {
                                month: "short",
                                day: "numeric",
                                hour: "numeric",
                                minute: "2-digit",
                              })}`}
                        </span>
                        {rem.require_photo_proof && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                            <Camera className="h-3 w-3" />
                            Proof
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-white">
                        {rem.title}
                      </p>
                      {rem.completed_at && (
                        <p className="text-[11px] text-emerald-400">
                          Last completed:{" "}
                          {new Date(rem.completed_at).toLocaleDateString()}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 gap-1">
                      <button
                        type="button"
                        onClick={() => onTriggerAlarm(rem)}
                        title="Open Intense Alarm"
                        className="rounded-lg border border-amber-500/40 bg-amber-500/15 p-1.5 text-amber-300"
                      >
                        <BellRing className="h-3.5 w-3.5" />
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
                        title="Add recurring OS Calendar Alarm (.ics)"
                        className="rounded-lg border border-zinc-700 bg-zinc-800 p-1.5 text-sky-300"
                      >
                        <CalendarClock className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRecurring(rem.id)}
                        title="Delete routine"
                        className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => onSnoozeRecurring(rem, 60)}
                      className="flex flex-1 items-center justify-center gap-1 rounded-xl border border-zinc-700 bg-zinc-800 py-2 text-xs font-bold text-zinc-200 hover:border-amber-500/50"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      Snooze +1h
                    </button>
                    <button
                      type="button"
                      onClick={() => onCompleteRecurring(rem)}
                      className="flex flex-[1.5] items-center justify-center gap-1 rounded-xl bg-emerald-500 py-2 text-xs font-bold text-zinc-950 hover:bg-emerald-400"
                    >
                      {rem.require_photo_proof ? (
                        <Camera className="h-3.5 w-3.5" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      {rem.require_photo_proof
                        ? "Completed (Snap Proof)"
                        : "Completed → Schedule Next"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 2: Daily Rituals ("Did I already do it today?") */}
      <section className="space-y-3 border-t border-zinc-800/80 pt-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Daily Ritual Checks
            </h2>
            <p className="text-xs text-zinc-400">
              Never panic wondering &ldquo;Did I lock the door today?&rdquo;
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-300">
            <Flame className="h-3.5 w-3.5" />
            {profile.streak_days}d streak
          </span>
        </div>

        <div className="space-y-2.5">
          {dailyChecks.map((check) => {
            const doneToday = check.last_completed_date === today;
            return (
              <div
                key={check.id}
                className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                  doneToday
                    ? "border-emerald-500/35 bg-emerald-950/20"
                    : "border-zinc-800 bg-zinc-900/75"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  {doneToday && check.last_proof_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={check.last_proof_url}
                      alt={check.title}
                      className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-emerald-400/50"
                    />
                  ) : (
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                        doneToday
                          ? "bg-emerald-500/20 text-emerald-400"
                          : "bg-zinc-800 text-zinc-400"
                      }`}
                    >
                      {check.require_photo_proof ? (
                        <Camera className="h-5 w-5" />
                      ) : (
                        <CheckCircle2 className="h-5 w-5" />
                      )}
                    </div>
                  )}

                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      {RITUAL_LABELS[check.ritual_slot]} • {check.streak}d
                    </span>
                    <p className="truncate text-sm font-bold text-white">
                      {check.title}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {doneToday && check.last_completed_at
                        ? `Verified today at ${new Date(
                            check.last_completed_at
                          ).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}`
                        : check.require_photo_proof
                          ? "Needs live photo proof today"
                          : "Not checked today"}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onCompleteDailyCheck(check)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                      doneToday
                        ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                        : "bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                    }`}
                  >
                    {doneToday
                      ? "Done ✓"
                      : check.require_photo_proof
                        ? "Snap Proof"
                        : "Done"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteDailyCheck(check.id)}
                    title="Remove daily check"
                    className="rounded-xl p-2 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Add Daily Check */}
        <form
          onSubmit={handleDailySubmit}
          className="flex flex-col gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            value={newCheckTitle}
            onChange={(e) => setNewCheckTitle(e.target.value)}
            placeholder="Add daily check (e.g. Lock door, Gas stove off)"
            className="flex-1 bg-transparent px-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none"
          />
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={newCheckSlot}
              onChange={(e) => setNewCheckSlot(e.target.value as RitualSlot)}
              className="rounded-xl border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-[11px] text-zinc-200"
            >
              <option value="morning">Morning</option>
              <option value="leaving_home">Leaving Home</option>
              <option value="night">Before Bed</option>
            </select>
            <label className="flex items-center gap-1 text-[11px] text-zinc-300">
              <input
                type="checkbox"
                checked={newCheckProof}
                onChange={(e) => setNewCheckProof(e.target.checked)}
                className="accent-emerald-500"
              />
              Photo Proof
            </label>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-zinc-100 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        </form>

        {/* Weekly WebApp Wake-Up Card */}
        <div className="flex flex-col gap-2 rounded-2xl border border-sky-500/30 bg-sky-950/20 p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-bold text-sky-300">
              <CalendarClock className="h-4 w-4" />
              Weekly WebApp Wake-Up (Never Go Dormant)
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              Vercel wakes the server every Monday 9:00 AM IST. Add the weekly
              phone calendar alarm so your phone opens ZeroForget too.
            </p>
          </div>
          <button
            type="button"
            onClick={() => downloadWeeklyWakeupIcs(window.location.origin)}
            className="shrink-0 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-sky-400"
          >
            Add Weekly Phone Alarm (.ics)
          </button>
        </div>
      </section>

      {/* SECTION 3: Friend Circle & Multi-User Linking */}
      <section className="space-y-3 border-t border-zinc-800/80 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-white">
              <Users className="h-4 w-4 text-sky-400" />
              Accountability Circle
            </h2>
            <p className="text-xs text-zinc-400">
              Link friends to nudge each other &amp; verify photo proofs
            </p>
          </div>

          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/20"
          >
            <Copy className="h-3.5 w-3.5" />
            {copied ? "Copied!" : `My Code: ${profile.friend_code}`}
          </button>
        </div>

        <form onSubmit={handleLinkSubmit} className="flex gap-2">
          <input
            type="text"
            value={friendCodeInput}
            onChange={(e) => setFriendCodeInput(e.target.value)}
            placeholder="Enter friend's code (e.g. ZF-4829)"
            className="flex-1 rounded-2xl border border-zinc-800 bg-zinc-900 px-3.5 py-2.5 text-xs uppercase text-white placeholder-zinc-500 focus:border-sky-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-2xl bg-sky-500 px-4 py-2.5 text-xs font-bold text-zinc-950 hover:bg-sky-400"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Link Friend
          </button>
        </form>
        {linkStatus && <p className="text-xs text-sky-300">{linkStatus}</p>}

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {friends.map((friend) => (
            <div
              key={friend.id}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/75 p-3.5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold text-zinc-950"
                    style={{ backgroundColor: friend.avatar_color || "#38bdf8" }}
                  >
                    {friend.display_name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">
                      {friend.display_name}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {friend.friend_code} • {friend.reliability_score}% reliable
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] text-amber-300">
                  {friend.streak_days}d
                </span>
              </div>

              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onSendNudge(
                      friend,
                      `Hey ${friend.display_name}! Quick ZeroForget nudge — check your pending task!`
                    )
                  }
                  className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-amber-500/15 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/25"
                >
                  <Bell className="h-3.5 w-3.5" />
                  Nudge
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Hey ${friend.display_name}! ZeroForget reminder nudge — don't forget to send your live photo proof!`
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-500/15 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  WhatsApp
                </a>
              </div>
            </div>
          ))}
        </div>

        {friends.length > 0 && (
          <form
            onSubmit={handleAssignSubmit}
            className="space-y-2 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-3.5"
          >
            <p className="flex items-center gap-1.5 text-xs font-bold text-zinc-200">
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              Send a Reminder to a Friend
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                value={assignFriendId || friends[0]?.id}
                onChange={(e) => setAssignFriendId(e.target.value)}
                className="rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white"
              >
                {friends.map((f) => (
                  <option key={f.id} value={f.id}>
                    To: {f.display_name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={assignTaskTitle}
                onChange={(e) => setAssignTaskTitle(e.target.value)}
                placeholder='e.g. "Bring charger tomorrow" or "Send notes"'
                className="flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-white placeholder-zinc-500"
              />
            </div>
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-[11px] text-zinc-300">
                <input
                  type="checkbox"
                  checked={assignProof}
                  onChange={(e) => setAssignProof(e.target.checked)}
                  className="accent-emerald-500"
                />
                Require Live Photo Proof from friend
              </label>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-sky-500 px-3.5 py-1.5 text-xs font-bold text-zinc-950 hover:bg-sky-400"
              >
                <Send className="h-3 w-3" />
                Assign
              </button>
            </div>
          </form>
        )}

        {nudges.length > 0 && (
          <div className="space-y-2 pt-1">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Recent Nudges &amp; Proof Activity
            </h3>
            {nudges.slice(0, 6).map((n) => (
              <div
                key={n.id}
                className="rounded-2xl border border-zinc-800/80 bg-zinc-900/50 px-3.5 py-2.5 text-xs"
              >
                <p className="text-zinc-200">{n.message}</p>
                <p className="mt-1 text-[10px] text-zinc-500">
                  {n.kind.toUpperCase()} •{" "}
                  {new Date(n.created_at).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
