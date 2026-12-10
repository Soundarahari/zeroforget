export type ContextTag =
  | "Leaving Home"
  | "Outside / Store"
  | "At Work"
  | "Home"
  | "Anytime";

export type PriorityLevel = "low" | "medium" | "high";
export type NagLevel = "normal" | "persistent" | "critical";
export type ReminderStatus = "pending" | "snoozed" | "completed";
export type RecurrenceRule = "once" | "weekly" | "monthly";
export type VaultCategory =
  | "object_location"
  | "iou"
  | "parked"
  | "idea"
  | "note";
export type RitualSlot = "morning" | "leaving_home" | "night";
export type CaptureBucket = "reminder" | "vault" | "daily" | "friend_task";

export function priorityToBehavior(priority: PriorityLevel): {
  nagLevel: NagLevel;
  requirePhotoProof: boolean;
  alarmMode: string;
} {
  if (priority === "high") {
    return {
      nagLevel: "critical",
      requirePhotoProof: true,
      alarmMode: "Talkback Alarm + Live Photo Proof + Buddy Escalation",
    };
  }
  if (priority === "medium") {
    return {
      nagLevel: "persistent",
      requirePhotoProof: false,
      alarmMode: "Talkback Alarm + Persistent Reminder",
    };
  }
  return {
    nagLevel: "normal",
    requirePhotoProof: false,
    alarmMode: "Gentle Reminder Notification",
  };
}

export function computeNextOccurrenceIso(
  currentIso: string,
  recurrence: RecurrenceRule
): string {
  const base = new Date(currentIso);
  const now = new Date();
  const next = Number.isNaN(base.getTime()) ? new Date() : new Date(base.getTime());

  if (recurrence === "weekly") {
    do {
      next.setDate(next.getDate() + 7);
    } while (next.getTime() <= now.getTime());
    return next.toISOString();
  }

  if (recurrence === "monthly") {
    const targetDay = next.getDate();
    do {
      const m = next.getMonth();
      next.setDate(1);
      next.setMonth(m + 1);
      const daysInTargetMonth = new Date(
        next.getFullYear(),
        next.getMonth() + 1,
        0
      ).getDate();
      next.setDate(Math.min(targetDay, daysInTargetMonth));
    } while (next.getTime() <= now.getTime());
    return next.toISOString();
  }

  return next.toISOString();
}

export interface UserProfile {
  id: string;
  display_name: string;
  email?: string | null;
  friend_code: string;
  reliability_score: number;
  streak_days: number;
  avatar_color: string;
}

export interface ReminderItem {
  id: string;
  owner_id: string;
  assignee_id: string;
  escalation_buddy_id?: string | null;
  title: string;
  raw_transcript?: string | null;
  context_tag: ContextTag;
  due_at: string;
  status: ReminderStatus;
  recurrence?: RecurrenceRule;
  snooze_count: number;
  priority?: PriorityLevel;
  nag_level: NagLevel;
  require_photo_proof: boolean;
  proof_photo_url?: string | null;
  proof_captured_at?: string | null;
  completed_at?: string | null;
  escalated_at?: string | null;
  created_at: string;
}

export interface VaultItem {
  id: string;
  owner_id: string;
  title: string;
  notes?: string | null;
  category: VaultCategory;
  raw_transcript?: string | null;
  photo_url?: string | null;
  person_name?: string | null;
  amount_inr?: number | null;
  created_at: string;
}

export interface DailyCheckItem {
  id: string;
  owner_id: string;
  title: string;
  ritual_slot: RitualSlot;
  require_photo_proof: boolean;
  last_completed_date?: string | null;
  last_completed_at?: string | null;
  last_proof_url?: string | null;
  streak: number;
  created_at: string;
}

export interface NudgeItem {
  id: string;
  sender_id: string;
  recipient_id: string;
  reminder_id?: string | null;
  message: string;
  kind: "nudge" | "escalation" | "proof_verified";
  read_at?: string | null;
  created_at: string;
}

export interface ParsedCapture {
  bucket: CaptureBucket;
  title: string;
  rawTranscript: string;
  dueAtIso: string;
  contextTag: ContextTag;
  priority: PriorityLevel;
  recurrence: RecurrenceRule;
  requirePhotoProof: boolean;
  nagLevel: NagLevel;
  vaultCategory: VaultCategory;
  ritualSlot: RitualSlot;
  personName?: string;
  amountInr?: number;
  notes?: string;
  engine: "gemini" | "offline";
}

export interface AppAnalysisResult {
  summary: string;
  urgentFocus: string[];
  forgottenRisks: string[];
  quickAnswer?: string;
  suggestedAction?: string;
  engine: "gemini" | "offline";
}
