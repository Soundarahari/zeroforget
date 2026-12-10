import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  type Firestore,
} from "firebase/firestore";
import type { User } from "firebase/auth";
import type {
  DailyCheckItem,
  NudgeItem,
  ReminderItem,
  UserProfile,
  VaultItem,
} from "@/types/zeroforget";
import type { ZeroForgetState } from "@/lib/zeroforget-data";

const AVATAR_COLORS = ["#f59e0b", "#10b981", "#38bdf8", "#a78bfa", "#fb7185"];

function generateFriendCode(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i += 1) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  const suffix = hash.toString(36).toUpperCase().padStart(4, "0").slice(0, 4);
  return `ZF-${suffix}`;
}

export function buildVisibleTo(
  ownerId: string,
  assigneeId: string,
  escalationBuddyId?: string | null
): string[] {
  const set = new Set<string>([ownerId, assigneeId]);
  if (escalationBuddyId) set.add(escalationBuddyId);
  return Array.from(set);
}

export async function ensureFirebaseProfile(
  db: Firestore,
  user: User,
  preferredName?: string
): Promise<UserProfile> {
  const profileRef = doc(db, "profiles", user.uid);
  const snap = await getDoc(profileRef);
  if (snap.exists()) {
    return snap.data() as UserProfile;
  }

  const displayName =
    preferredName?.trim() ||
    user.displayName ||
    user.email?.split("@")[0] ||
    "Friend";

  const created: UserProfile = {
    id: user.uid,
    display_name: displayName,
    email: user.email ?? null,
    friend_code: generateFriendCode(user.uid),
    reliability_score: 100,
    streak_days: 0,
    avatar_color:
      AVATAR_COLORS[user.uid.charCodeAt(0) % AVATAR_COLORS.length] || "#f59e0b",
  };

  await setDoc(profileRef, created);
  return created;
}

export async function loadFirebaseState(
  db: Firestore,
  user: User
): Promise<ZeroForgetState> {
  const profile = await ensureFirebaseProfile(db, user);

  const [friendshipsSnap, remindersSnap, vaultSnap, dailySnap, nudgesSnap] =
    await Promise.all([
      getDocs(
        query(
          collection(db, "friendships"),
          where("participants", "array-contains", user.uid)
        )
      ),
      getDocs(
        query(
          collection(db, "reminders"),
          where("visible_to", "array-contains", user.uid)
        )
      ),
      getDocs(
        query(
          collection(db, "vault_items"),
          where("owner_id", "==", user.uid)
        )
      ),
      getDocs(
        query(
          collection(db, "daily_checks"),
          where("owner_id", "==", user.uid)
        )
      ),
      getDocs(
        query(
          collection(db, "nudges"),
          where("participants", "array-contains", user.uid)
        )
      ),
    ]);

  const friendIdSet = new Set<string>();
  friendshipsSnap.docs.forEach((d) => {
    const participants = (d.data().participants as string[]) || [];
    participants.forEach((pid) => {
      if (pid !== user.uid) friendIdSet.add(pid);
    });
  });

  const friendProfiles = await Promise.all(
    Array.from(friendIdSet).map(async (fid) => {
      const fSnap = await getDoc(doc(db, "profiles", fid));
      return fSnap.exists() ? (fSnap.data() as UserProfile) : null;
    })
  );

  const reminders = remindersSnap.docs
    .map((d) => ({ ...(d.data() as ReminderItem), id: d.id }))
    .sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at));

  const vaultItems = vaultSnap.docs
    .map((d) => ({ ...(d.data() as VaultItem), id: d.id }))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

  const dailyChecks = dailySnap.docs
    .map((d) => ({ ...(d.data() as DailyCheckItem), id: d.id }))
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));

  const nudges = nudgesSnap.docs
    .map((d) => ({ ...(d.data() as NudgeItem), id: d.id }))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
    .slice(0, 20);

  return {
    profile,
    friends: friendProfiles.filter((f): f is UserProfile => Boolean(f)),
    reminders,
    vaultItems,
    dailyChecks,
    nudges,
  };
}

export async function linkFirebaseFriendByCode(
  db: Firestore,
  myUid: string,
  rawCode: string
): Promise<{ error?: string }> {
  const code = rawCode.trim().toUpperCase();
  const snap = await getDocs(
    query(collection(db, "profiles"), where("friend_code", "==", code))
  );

  if (snap.empty) {
    return { error: `No ZeroForget user found with code ${code}` };
  }

  const target = snap.docs[0].data() as UserProfile;
  if (target.id === myUid) {
    return { error: "You cannot add yourself as a friend" };
  }

  const pair = [myUid, target.id].sort();
  const friendshipId = `${pair[0]}_${pair[1]}`;
  await setDoc(doc(db, "friendships", friendshipId), {
    participants: pair,
    created_at: new Date().toISOString(),
  });

  return {};
}
