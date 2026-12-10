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
    id: "local-user",
    display_name: "Me",
    email: null,
    friend_code: "ZF-0000",
    reliability_score: 100,
    streak_days: 0,
    avatar_color: "#f59e0b",
  },
  friends: [],
  reminders: [],
  vaultItems: [],
  dailyChecks: [],
  nudges: [],
};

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
