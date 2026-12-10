import { getDownloadURL, ref, uploadBytes, type FirebaseStorage } from "firebase/storage";
import type {
  DailyCheckItem,
  NudgeItem,
  ReminderItem,
  UserProfile,
  VaultItem,
} from "@/types/zeroforget";

export interface ZeroForgetState {
  profile: UserProfile;
  friends: UserProfile[];
  reminders: ReminderItem[];
  vaultItems: VaultItem[];
  dailyChecks: DailyCheckItem[];
  nudges: NudgeItem[];
}

export function todayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export const EMPTY_ZEROFORGET_STATE: ZeroForgetState = {
  profile: {
    id: "sandbox-me",
    display_name: "You (Demo)",
    email: "demo@zeroforget.app",
    friend_code: "ZF-7421",
    reliability_score: 94,
    streak_days: 5,
    avatar_color: "#f59e0b",
  },
  friends: [],
  reminders: [],
  vaultItems: [],
  dailyChecks: [],
  nudges: [],
};

export function createSandboxState(): ZeroForgetState {
  const now = Date.now();
  const meId = "sandbox-me";
  const karthikId = "sandbox-karthik";
  const priyaId = "sandbox-priya";

  return {
    profile: {
      id: meId,
      display_name: "You (Demo)",
      email: "demo@zeroforget.app",
      friend_code: "ZF-7421",
      reliability_score: 94,
      streak_days: 5,
      avatar_color: "#f59e0b",
    },
    friends: [
      {
        id: karthikId,
        display_name: "Karthik",
        friend_code: "ZF-1094",
        reliability_score: 88,
        streak_days: 3,
        avatar_color: "#10b981",
      },
      {
        id: priyaId,
        display_name: "Priya",
        friend_code: "ZF-5538",
        reliability_score: 97,
        streak_days: 9,
        avatar_color: "#38bdf8",
      },
    ],
    reminders: [
      {
        id: "rem-1",
        owner_id: meId,
        assignee_id: meId,
        escalation_buddy_id: karthikId,
        title: "Return Karthik's helmet & snap photo proof",
        raw_transcript:
          "Innaiku Karthik helmet thiruppi kudukkanum, photo proof venum",
        context_tag: "Leaving Home",
        due_at: new Date(now - 2 * 60 * 1000).toISOString(),
        status: "pending",
        snooze_count: 1,
        nag_level: "critical",
        require_photo_proof: true,
        created_at: new Date(now - 60 * 60 * 1000).toISOString(),
      },
      {
        id: "rem-2",
        owner_id: meId,
        assignee_id: meId,
        escalation_buddy_id: priyaId,
        title: "Buy milk & curd on the way home",
        raw_transcript: "Kadai pakkam pogum podhu milk curd vaanganum",
        context_tag: "Outside / Store",
        due_at: new Date(now + 45 * 60 * 1000).toISOString(),
        status: "pending",
        snooze_count: 0,
        nag_level: "normal",
        require_photo_proof: false,
        created_at: new Date(now - 30 * 60 * 1000).toISOString(),
      },
      {
        id: "rem-3",
        owner_id: meId,
        assignee_id: karthikId,
        escalation_buddy_id: meId,
        title: "Karthik: Send trip photos & split dinner bill",
        raw_transcript: "Karthik ku trip photos anuppa remind pannu",
        context_tag: "Anytime",
        due_at: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
        status: "pending",
        snooze_count: 0,
        nag_level: "persistent",
        require_photo_proof: true,
        created_at: new Date(now - 20 * 60 * 1000).toISOString(),
      },
    ],
    vaultItems: [
      {
        id: "vault-1",
        owner_id: meId,
        title: "Passport & spare house key in blue bag top zip",
        notes: "Inside cupboard right shelf",
        category: "object_location",
        raw_transcript: "Passport and spare key blue bag top zip la vechiruken",
        created_at: new Date(now - 24 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: "vault-2",
        owner_id: meId,
        title: "Bike parked near Basement Pillar B4",
        notes: "Near elevator exit",
        category: "parked",
        raw_transcript: "Mall basement pillar B4 pakkathula bike park pannen",
        created_at: new Date(now - 3 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: "vault-3",
        owner_id: meId,
        title: "Ramesh borrowed ₹500 for lunch",
        notes: "Asked to GPay back Friday",
        category: "iou",
        person_name: "Ramesh",
        amount_inr: 500,
        raw_transcript: "Ramesh ku 500rs lunch ku kuduthen",
        created_at: new Date(now - 48 * 60 * 60 * 1000).toISOString(),
      },
    ],
    dailyChecks: [
      {
        id: "daily-1",
        owner_id: meId,
        title: "Lock main gate & house door",
        ritual_slot: "leaving_home",
        require_photo_proof: true,
        streak: 5,
        created_at: new Date(now - 5 * 24 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: "daily-2",
        owner_id: meId,
        title: "Gas stove knob OFF check",
        ritual_slot: "night",
        require_photo_proof: true,
        streak: 4,
        created_at: new Date(now - 5 * 24 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: "daily-3",
        owner_id: meId,
        title: "Morning vitamin / medicine",
        ritual_slot: "morning",
        require_photo_proof: false,
        last_completed_date: todayDateString(),
        last_completed_at: new Date(now - 4 * 60 * 60 * 1000).toISOString(),
        streak: 7,
        created_at: new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString(),
      },
    ],
    nudges: [
      {
        id: "nudge-1",
        sender_id: karthikId,
        recipient_id: meId,
        reminder_id: "rem-1",
        message:
          "Machan, you snoozed my helmet return once already! Snap proof when done 😄",
        kind: "nudge",
        created_at: new Date(now - 10 * 60 * 1000).toISOString(),
      },
    ],
  };
}

export async function uploadProofImage(
  storage: FirebaseStorage | null,
  userId: string,
  dataUrl: string
): Promise<string> {
  if (!storage) return dataUrl;

  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const storageRef = ref(storage, `proofs/${userId}/${Date.now()}.jpg`);
    await uploadBytes(storageRef, blob, { contentType: "image/jpeg" });
    return await getDownloadURL(storageRef);
  } catch (err) {
    console.warn("Firebase Storage upload fallback to inline data URL:", err);
    return dataUrl;
  }
}
