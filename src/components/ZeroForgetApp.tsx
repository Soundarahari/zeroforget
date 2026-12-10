"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getRedirectResult, onAuthStateChanged, type User } from "firebase/auth";
import { ensureFirebaseProfile } from "@/lib/firebase/data";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  Bell,
  BellRing,
  Cloud,
  Download,
  Flame,
  Mic,
  Plus,
  Users,
  Vault,
} from "lucide-react";
import {
  computeNextOccurrenceIso,
  priorityToBehavior,
  type DailyCheckItem,
  type NudgeItem,
  type ParsedCapture,
  type PriorityLevel,
  type RecurrenceRule,
  type ReminderItem,
  type RitualSlot,
  type UserProfile,
  type VaultCategory,
  type VaultItem,
} from "@/types/zeroforget";
import {
  EMPTY_ZEROFORGET_STATE,
  todayDateString,
  uploadProofImage,
  type ZeroForgetState,
} from "@/lib/zeroforget-data";
import { getFirebaseServices } from "@/lib/firebase/client";
import {
  buildVisibleTo,
  linkFirebaseFriendByCode,
  loadFirebaseState,
} from "@/lib/firebase/data";
import {
  triggerBrowserNotification,
  unlockAudioEngine,
  updateAppBadgeCount,
} from "@/lib/audio-alarm";
import {
  sendWebPushToUser,
  subscribeAndSaveWebPush,
} from "@/lib/push-client";
import { RemindersTab } from "@/components/RemindersTab";
import { VaultTab } from "@/components/VaultTab";
import { CircleDailyTab } from "@/components/CircleDailyTab";
import { UniversalCaptureModal } from "@/components/UniversalCaptureModal";
import { CameraProofModal } from "@/components/CameraProofModal";
import { AlarmTakeoverModal } from "@/components/AlarmTakeoverModal";
import { AuthAndSetupModal } from "@/components/AuthAndSetupModal";
import { LoginScreen } from "@/components/LoginScreen";
import { AiAssistantPanel } from "@/components/AiAssistantPanel";

type ActiveTab = "reminders" | "vault" | "circle";

const LOCAL_STORAGE_KEY = "zeroforget_local_v2";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function ZeroForgetApp() {
  const [state, setState] = useState<ZeroForgetState>(EMPTY_ZEROFORGET_STATE);
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>("reminders");

  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [firebaseConfigured, setFirebaseConfigured] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);

  const [captureOpen, setCaptureOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);

  const [proofTarget, setProofTarget] = useState<
    | { kind: "reminder"; item: ReminderItem }
    | { kind: "daily"; item: DailyCheckItem }
    | null
  >(null);

  const [alarmReminder, setAlarmReminder] = useState<ReminderItem | null>(null);
  const [nowMs, setNowMs] = useState(0);
  const firedAlarmIdsRef = useRef<Set<string>>(new Set());
  const seenNudgeIdsRef = useRef<Set<string>>(new Set());

  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [notifGranted, setNotifGranted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const authUserId = authUser?.uid ?? null;
  const authEmail = authUser?.email ?? null;
  const isCloudActive = Boolean(firebaseConfigured && authUserId);

  const loadLocalEmptyOrSaved = useCallback(() => {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (raw) {
        setState(JSON.parse(raw) as ZeroForgetState);
      } else {
        setState(EMPTY_ZEROFORGET_STATE);
      }
    } catch {
      setState(EMPTY_ZEROFORGET_STATE);
    }
  }, []);

  const reloadCloudState = useCallback(async (user: User) => {
    const services = getFirebaseServices();
    if (!services) return;
    const loaded = await loadFirebaseState(services.db, user);
    loaded.nudges.forEach((n) => seenNudgeIdsRef.current.add(n.id));
    setState(loaded);
  }, []);

  const refreshConfigAndSession = useCallback(async () => {
    try {
      const res = await fetch("/api/config-status");
      const cfg = (await res.json()) as {
        geminiConfigured: boolean;
        firebaseConfigured: boolean;
      };
      setGeminiConfigured(cfg.geminiConfigured);
      setFirebaseConfigured(cfg.firebaseConfigured);

      const services = getFirebaseServices();
      if (cfg.firebaseConfigured && services?.auth.currentUser) {
        setAuthUser(services.auth.currentUser);
        await reloadCloudState(services.auth.currentUser);
      } else {
        setAuthUser(null);
        loadLocalEmptyOrSaved();
      }
    } catch {
      loadLocalEmptyOrSaved();
    } finally {
      setHydrated(true);
    }
  }, [loadLocalEmptyOrSaved, reloadCloudState]);

  useEffect(() => {
    let unsubAuth: (() => void) | undefined;

    const unlock = () => unlockAudioEngine();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });

    const timer = setTimeout(async () => {
      if (typeof Notification !== "undefined") {
        setNotifGranted(Notification.permission === "granted");
      }
      await refreshConfigAndSession();

      const services = getFirebaseServices();
      if (services) {
        const redirectCred = await getRedirectResult(services.auth).catch(() => null);
        if (redirectCred?.user) {
          await ensureFirebaseProfile(services.db, redirectCred.user);
        }
        unsubAuth = onAuthStateChanged(services.auth, async (user) => {
          setAuthUser(user);
          if (user) {
            await reloadCloudState(user);
            if (
              typeof Notification !== "undefined" &&
              Notification.permission === "granted"
            ) {
              void subscribeAndSaveWebPush(user.uid, services.db);
            }
          } else {
            setState(EMPTY_ZEROFORGET_STATE);
          }
          setHydrated(true);
        });
      }
    }, 0);

    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    return () => {
      clearTimeout(timer);
      unsubAuth?.();
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, [refreshConfigAndSession, reloadCloudState]);

  useEffect(() => {
    if (!hydrated || isCloudActive || firebaseConfigured) return;
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota
    }
  }, [state, hydrated, isCloudActive, firebaseConfigured]);

  useEffect(() => {
    if (!isCloudActive || !authUserId) return;
    const services = getFirebaseServices();
    if (!services) return;

    const unsubReminders = onSnapshot(
      query(
        collection(services.db, "reminders"),
        where("visible_to", "array-contains", authUserId)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as ReminderItem), id: d.id }))
          .sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at));
        setState((prev) => ({ ...prev, reminders: list }));
      }
    );

    const unsubNudges = onSnapshot(
      query(
        collection(services.db, "nudges"),
        where("participants", "array-contains", authUserId)
      ),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as NudgeItem), id: d.id }))
          .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
          .slice(0, 20);

        list.forEach((n) => {
          if (
            n.recipient_id === authUserId &&
            !seenNudgeIdsRef.current.has(n.id)
          ) {
            seenNudgeIdsRef.current.add(n.id);
            showToast(n.message);
            void triggerBrowserNotification("ZeroForget Nudge!", n.message);
          }
        });

        setState((prev) => ({ ...prev, nudges: list }));
      }
    );

    return () => {
      unsubReminders();
      unsubNudges();
    };
  }, [isCloudActive, authUserId, showToast]);

  const handleEscalateReminder = useCallback(
    async (reminder: ReminderItem) => {
      const buddy = state.friends.find(
        (f) => f.id === reminder.escalation_buddy_id
      );
      if (!buddy) return;

      const msg = `Escalation: ${state.profile.display_name} still hasn't completed "${reminder.title}"!`;
      const nowIso = new Date().toISOString();

      if (isCloudActive && authUserId) {
        const services = getFirebaseServices();
        if (services) {
          await updateDoc(doc(services.db, "reminders", reminder.id), {
            escalated_at: nowIso,
          });
          await addDoc(collection(services.db, "nudges"), {
            sender_id: authUserId,
            recipient_id: buddy.id,
            participants: [authUserId, buddy.id],
            reminder_id: reminder.id,
            message: msg,
            kind: "escalation",
            created_at: nowIso,
          });
          void sendWebPushToUser(buddy.id, services.db, {
            title: "ZeroForget Buddy Escalation!",
            message: msg,
            reminderId: reminder.id,
          });
        }
      } else {
        setState((prev) => ({
          ...prev,
          reminders: prev.reminders.map((r) =>
            r.id === reminder.id ? { ...r, escalated_at: nowIso } : r
          ),
          nudges: [
            {
              id: `nudge-${Date.now()}`,
              sender_id: prev.profile.id,
              recipient_id: buddy.id,
              reminder_id: reminder.id,
              message: msg,
              kind: "escalation",
              created_at: nowIso,
            },
            ...prev.nudges,
          ],
        }));
      }

      showToast(`Alerted ${buddy.display_name} about "${reminder.title}"!`);
    },
    [state.friends, state.profile.display_name, isCloudActive, authUserId, showToast]
  );

  // Priority-based Alarm & Auto-Escalation watcher (runs every 2s + on focus/visibility + ?alarm=id)
  useEffect(() => {
    const checkDue = () => {
      const currentMs = Date.now();
      setNowMs(currentMs);
      const myPending = state.reminders.filter(
        (r) => r.status !== "completed" && r.assignee_id === state.profile.id
      );

      // Deep-link support from Push Notification or Calendar .ics (?alarm=<id>)
      const params = new URLSearchParams(window.location.search);
      const deepAlarmId = params.get("alarm");
      if (deepAlarmId && !alarmReminder) {
        const target = myPending.find((r) => r.id === deepAlarmId);
        if (target) {
          setAlarmReminder(target);
          window.history.replaceState({}, "", "/");
          return;
        }
      }

      const dueNow = myPending.filter((r) => Date.parse(r.due_at) <= currentMs + 5000);

      updateAppBadgeCount(dueNow.length);

      for (const rem of dueNow) {
        const key = `${rem.id}:${rem.due_at}`;
        const isHigh = rem.priority === "high" || rem.nag_level === "critical";
        const isMedium =
          rem.priority === "medium" || rem.nag_level === "persistent";

        // Auto-escalate high priority tasks overdue > 10 mins
        if (
          isHigh &&
          rem.escalation_buddy_id &&
          !rem.escalated_at &&
          currentMs - Date.parse(rem.due_at) > 10 * 60 * 1000
        ) {
          void handleEscalateReminder(rem);
        }

        if (!firedAlarmIdsRef.current.has(key)) {
          if ((isHigh || isMedium) && !alarmReminder) {
            firedAlarmIdsRef.current.add(key);
            setAlarmReminder(rem);
            void triggerBrowserNotification(
              isHigh ? "ZEROFORGET CRITICAL ALARM!" : "ZeroForget Alarm!",
              rem.title,
              rem.id
            );
            break;
          } else if (!isHigh && !isMedium) {
            firedAlarmIdsRef.current.add(key);
            showToast(`Reminder: ${rem.title}`);
            void triggerBrowserNotification(
              "ZeroForget Reminder",
              rem.title,
              rem.id
            );
          }
        }
      }
    };

    checkDue();
    const timer = setInterval(checkDue, 2000);
    const onWake = () => checkDue();
    window.addEventListener("focus", onWake);
    document.addEventListener("visibilitychange", onWake);

    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onWake);
    };
  }, [
    state.reminders,
    state.profile.id,
    alarmReminder,
    handleEscalateReminder,
    showToast,
  ]);

  const pendingCount = useMemo(
    () =>
      state.reminders.filter(
        (r) =>
          r.status !== "completed" &&
          r.assignee_id === state.profile.id &&
          (!r.recurrence || r.recurrence === "once")
      ).length,
    [state.reminders, state.profile.id]
  );

  const recurringReminders = useMemo(
    () =>
      state.reminders.filter(
        (r) => r.recurrence === "weekly" || r.recurrence === "monthly"
      ),
    [state.reminders]
  );

  const dueRecurringCount = useMemo(
    () =>
      nowMs > 0
        ? recurringReminders.filter(
            (r) => r.status !== "completed" && Date.parse(r.due_at) <= nowMs + 5000
          ).length
        : 0,
    [recurringReminders, nowMs]
  );

  async function handleSaveParsed(
    parsed: ParsedCapture,
    options: {
      assigneeId?: string;
      escalationBuddyId?: string;
      attachedPhotoUrl?: string;
    }
  ) {
    const services = getFirebaseServices();
    const uploadedPhoto =
      options.attachedPhotoUrl && isCloudActive && services && authUserId
        ? await uploadProofImage(
            services.storage,
            authUserId,
            options.attachedPhotoUrl
          )
        : options.attachedPhotoUrl;

    const nowIso = new Date().toISOString();

    if (parsed.bucket === "vault") {
      const newVault: VaultItem = {
        id: `vault-${Date.now()}`,
        owner_id: state.profile.id,
        title: parsed.title,
        notes: parsed.notes ?? null,
        category: parsed.vaultCategory,
        raw_transcript: parsed.rawTranscript,
        photo_url: uploadedPhoto ?? null,
        person_name: parsed.personName ?? null,
        amount_inr: parsed.amountInr ?? null,
        created_at: nowIso,
      };

      if (isCloudActive && services && authUserId && authUser) {
        await addDoc(collection(services.db, "vault_items"), {
          owner_id: authUserId,
          title: newVault.title,
          notes: newVault.notes,
          category: newVault.category,
          raw_transcript: newVault.raw_transcript,
          photo_url: newVault.photo_url,
          person_name: newVault.person_name,
          amount_inr: newVault.amount_inr,
          created_at: nowIso,
        });
        await reloadCloudState(authUser);
      } else {
        setState((prev) => ({
          ...prev,
          vaultItems: [newVault, ...prev.vaultItems],
        }));
      }
      setActiveTab("vault");
      showToast("Saved to Memory Vault!");
      return;
    }

    if (parsed.bucket === "daily") {
      if (isCloudActive && services && authUserId && authUser) {
        await addDoc(collection(services.db, "daily_checks"), {
          owner_id: authUserId,
          title: parsed.title,
          ritual_slot: parsed.ritualSlot,
          require_photo_proof: parsed.requirePhotoProof,
          streak: 0,
          created_at: nowIso,
        });
        await reloadCloudState(authUser);
      } else {
        const newCheck: DailyCheckItem = {
          id: `daily-${Date.now()}`,
          owner_id: state.profile.id,
          title: parsed.title,
          ritual_slot: parsed.ritualSlot,
          require_photo_proof: parsed.requirePhotoProof,
          streak: 0,
          created_at: nowIso,
        };
        setState((prev) => ({
          ...prev,
          dailyChecks: [newCheck, ...prev.dailyChecks],
        }));
      }
      setActiveTab("circle");
      showToast("Added to Daily Rituals!");
      return;
    }

    const targetAssignee =
      parsed.bucket === "friend_task" && options.assigneeId
        ? options.assigneeId
        : state.profile.id;

    if (isCloudActive && services && authUserId) {
      const buddyId = options.escalationBuddyId || null;
      await addDoc(collection(services.db, "reminders"), {
        owner_id: authUserId,
        assignee_id: targetAssignee,
        escalation_buddy_id: buddyId,
        visible_to: buildVisibleTo(authUserId, targetAssignee, buddyId),
        title: parsed.title,
        raw_transcript: parsed.rawTranscript,
        context_tag: parsed.contextTag,
        due_at: parsed.dueAtIso,
        status: "pending",
        recurrence: parsed.recurrence,
        snooze_count: 0,
        priority: parsed.priority,
        nag_level: parsed.nagLevel,
        require_photo_proof: parsed.requirePhotoProof,
        created_at: nowIso,
      });
    } else {
      const newRem: ReminderItem = {
        id: `rem-${Date.now()}`,
        owner_id: state.profile.id,
        assignee_id: targetAssignee,
        escalation_buddy_id: options.escalationBuddyId || null,
        title: parsed.title,
        raw_transcript: parsed.rawTranscript,
        context_tag: parsed.contextTag,
        due_at: parsed.dueAtIso,
        status: "pending",
        recurrence: parsed.recurrence,
        snooze_count: 0,
        priority: parsed.priority,
        nag_level: parsed.nagLevel,
        require_photo_proof: parsed.requirePhotoProof,
        created_at: nowIso,
      };
      setState((prev) => ({
        ...prev,
        reminders: [newRem, ...prev.reminders],
      }));
    }
    const isRecurringSave =
      parsed.recurrence === "weekly" || parsed.recurrence === "monthly";
    setActiveTab(isRecurringSave ? "circle" : "reminders");
    showToast(
      isRecurringSave
        ? `Saved ${parsed.recurrence} routine to Circle & Daily!`
        : `${parsed.priority.toUpperCase()} priority reminder saved!`
    );
  }

  async function handleSnoozeReminder(rem: ReminderItem, minutes: number) {
    if (rem.id === "test-intense-alarm") {
      setAlarmReminder(null);
      showToast(`Test alarm snoozed +${minutes}m ✓`);
      return;
    }
    const nextDue = new Date(Date.now() + minutes * 60 * 1000).toISOString();
    const nextCount = rem.snooze_count + 1;
    setAlarmReminder(null);

    if (isCloudActive && authUserId) {
      const services = getFirebaseServices();
      if (services) {
        await updateDoc(doc(services.db, "reminders", rem.id), {
          due_at: nextDue,
          status: "snoozed",
          snooze_count: nextCount,
        });
      }
    } else {
      setState((prev) => ({
        ...prev,
        reminders: prev.reminders.map((r) =>
          r.id === rem.id
            ? {
                ...r,
                due_at: nextDue,
                status: "snoozed",
                snooze_count: nextCount,
              }
            : r
        ),
      }));
    }
    showToast(`Snoozed +${minutes}m`);
  }

  async function finalizeReminderComplete(
    rem: ReminderItem,
    proofDataUrl?: string
  ) {
    if (rem.id === "test-intense-alarm") {
      setAlarmReminder(null);
      showToast("Test alarm + live camera proof verified ✓");
      return;
    }
    const services = getFirebaseServices();
    const proofUrl =
      proofDataUrl && isCloudActive && services && authUserId
        ? await uploadProofImage(services.storage, authUserId, proofDataUrl)
        : proofDataUrl;
    const nowIso = new Date().toISOString();
    const isRecurring =
      rem.recurrence === "weekly" || rem.recurrence === "monthly";
    const nextDue = isRecurring
      ? computeNextOccurrenceIso(rem.due_at, rem.recurrence!)
      : null;

    firedAlarmIdsRef.current.delete(`${rem.id}:${rem.due_at}`);

    if (isCloudActive && services && authUserId) {
      if (isRecurring && nextDue) {
        await updateDoc(doc(services.db, "reminders", rem.id), {
          status: "pending",
          due_at: nextDue,
          snooze_count: 0,
          escalated_at: null,
          completed_at: nowIso,
          proof_photo_url: proofUrl ?? rem.proof_photo_url ?? null,
          proof_captured_at: proofUrl ? nowIso : rem.proof_captured_at ?? null,
        });
      } else {
        await updateDoc(doc(services.db, "reminders", rem.id), {
          status: "completed",
          completed_at: nowIso,
          proof_photo_url: proofUrl ?? null,
          proof_captured_at: proofUrl ? nowIso : null,
        });
      }

      if (rem.escalation_buddy_id) {
        await addDoc(collection(services.db, "nudges"), {
          sender_id: authUserId,
          recipient_id: rem.escalation_buddy_id,
          participants: [authUserId, rem.escalation_buddy_id],
          reminder_id: rem.id,
          message: `${state.profile.display_name} completed "${rem.title}"${
            proofUrl ? " with Live Photo Proof ✓" : "!"
          }`,
          kind: "proof_verified",
          created_at: nowIso,
        });
      }
    } else {
      setState((prev) => ({
        ...prev,
        profile: {
          ...prev.profile,
          reliability_score: Math.min(100, prev.profile.reliability_score + 1),
        },
        reminders: prev.reminders.map((r) => {
          if (r.id !== rem.id) return r;
          if (isRecurring && nextDue) {
            return {
              ...r,
              status: "pending",
              due_at: nextDue,
              snooze_count: 0,
              escalated_at: null,
              completed_at: nowIso,
              proof_photo_url: proofUrl ?? r.proof_photo_url ?? null,
              proof_captured_at: proofUrl ? nowIso : r.proof_captured_at ?? null,
            };
          }
          return {
            ...r,
            status: "completed",
            completed_at: nowIso,
            proof_photo_url: proofUrl ?? null,
            proof_captured_at: proofUrl ? nowIso : null,
          };
        }),
      }));
    }

    setAlarmReminder(null);
    if (isRecurring && nextDue) {
      showToast(
        `Completed ✓ Next ${rem.recurrence} due: ${new Date(
          nextDue
        ).toLocaleDateString()}`
      );
    } else {
      showToast(proofUrl ? "Verified with Live Photo Proof ✓" : "Completed ✓");
    }
  }

  async function handleQuickPreset(preset: {
    title: string;
    recurrence: RecurrenceRule;
    priority: PriorityLevel;
    daysAhead: number;
  }) {
    const due = new Date();
    due.setDate(due.getDate() + preset.daysAhead);
    due.setHours(9, 0, 0, 0);
    const behavior = priorityToBehavior(preset.priority);

    await handleSaveParsed(
      {
        bucket: "reminder",
        title: preset.title,
        rawTranscript: preset.title,
        dueAtIso: due.toISOString(),
        contextTag: "Anytime",
        priority: preset.priority,
        recurrence: preset.recurrence,
        requirePhotoProof: behavior.requirePhotoProof,
        nagLevel: behavior.nagLevel,
        vaultCategory: "note",
        ritualSlot: "morning",
        engine: "offline",
      },
      {}
    );
  }

  function handleCompleteReminderClick(rem: ReminderItem) {
    if (rem.require_photo_proof) {
      setProofTarget({ kind: "reminder", item: rem });
      return;
    }
    void finalizeReminderComplete(rem);
  }

  async function finalizeDailyCheckComplete(
    check: DailyCheckItem,
    proofDataUrl?: string
  ) {
    const services = getFirebaseServices();
    const proofUrl =
      proofDataUrl && isCloudActive && services && authUserId
        ? await uploadProofImage(services.storage, authUserId, proofDataUrl)
        : proofDataUrl;
    const today = todayDateString();
    const nowIso = new Date().toISOString();
    const nextStreak =
      check.last_completed_date === today ? check.streak : check.streak + 1;

    if (isCloudActive && services && authUserId && authUser) {
      await updateDoc(doc(services.db, "daily_checks", check.id), {
        last_completed_date: today,
        last_completed_at: nowIso,
        last_proof_url: proofUrl ?? check.last_proof_url ?? null,
        streak: nextStreak,
      });
      await reloadCloudState(authUser);
    } else {
      setState((prev) => ({
        ...prev,
        dailyChecks: prev.dailyChecks.map((d) =>
          d.id === check.id
            ? {
                ...d,
                last_completed_date: today,
                last_completed_at: nowIso,
                last_proof_url: proofUrl ?? d.last_proof_url ?? null,
                streak: nextStreak,
              }
            : d
        ),
      }));
    }
    showToast(`Daily check verified: ${check.title}`);
  }

  function handleCompleteDailyClick(check: DailyCheckItem) {
    if (check.require_photo_proof) {
      setProofTarget({ kind: "daily", item: check });
      return;
    }
    void finalizeDailyCheckComplete(check);
  }

  async function handleDeleteReminder(id: string) {
    if (isCloudActive && authUserId && authUser) {
      const services = getFirebaseServices();
      if (services) {
        await deleteDoc(doc(services.db, "reminders", id));
      }
    } else {
      setState((prev) => ({
        ...prev,
        reminders: prev.reminders.filter((r) => r.id !== id),
      }));
    }
    showToast("Reminder deleted");
  }

  async function handleDeleteDailyCheck(id: string) {
    if (isCloudActive && authUserId && authUser) {
      const services = getFirebaseServices();
      if (services) {
        await deleteDoc(doc(services.db, "daily_checks", id));
        await reloadCloudState(authUser);
      }
    } else {
      setState((prev) => ({
        ...prev,
        dailyChecks: prev.dailyChecks.filter((d) => d.id !== id),
      }));
    }
    showToast("Daily check removed");
  }

  async function handleQuickAddVault(item: {
    title: string;
    category: VaultCategory;
    notes?: string;
    amount_inr?: number;
  }) {
    const nowIso = new Date().toISOString();
    if (isCloudActive && authUserId && authUser) {
      const services = getFirebaseServices();
      if (services) {
        await addDoc(collection(services.db, "vault_items"), {
          owner_id: authUserId,
          title: item.title,
          category: item.category,
          notes: item.notes ?? null,
          amount_inr: item.amount_inr ?? null,
          created_at: nowIso,
        });
        await reloadCloudState(authUser);
      }
    } else {
      const created: VaultItem = {
        id: `vault-${Date.now()}`,
        owner_id: state.profile.id,
        title: item.title,
        category: item.category,
        notes: item.notes ?? null,
        amount_inr: item.amount_inr ?? null,
        created_at: nowIso,
      };
      setState((prev) => ({
        ...prev,
        vaultItems: [created, ...prev.vaultItems],
      }));
    }
    showToast("Saved to Vault");
  }

  async function handleDeleteVault(id: string) {
    if (isCloudActive && authUserId && authUser) {
      const services = getFirebaseServices();
      if (services) {
        await deleteDoc(doc(services.db, "vault_items", id));
        await reloadCloudState(authUser);
      }
    } else {
      setState((prev) => ({
        ...prev,
        vaultItems: prev.vaultItems.filter((v) => v.id !== id),
      }));
    }
  }

  async function handleAddDailyCheck(item: {
    title: string;
    ritual_slot: RitualSlot;
    require_photo_proof: boolean;
  }) {
    const nowIso = new Date().toISOString();
    if (isCloudActive && authUserId && authUser) {
      const services = getFirebaseServices();
      if (services) {
        await addDoc(collection(services.db, "daily_checks"), {
          owner_id: authUserId,
          ...item,
          streak: 0,
          created_at: nowIso,
        });
        await reloadCloudState(authUser);
      }
    } else {
      setState((prev) => ({
        ...prev,
        dailyChecks: [
          ...prev.dailyChecks,
          {
            id: `daily-${Date.now()}`,
            owner_id: prev.profile.id,
            ...item,
            streak: 0,
            created_at: nowIso,
          },
        ],
      }));
    }
    showToast("Daily check added");
  }

  async function handleLinkFriend(code: string): Promise<string | null> {
    if (isCloudActive && authUserId && authUser) {
      const services = getFirebaseServices();
      if (!services) return "Firebase unavailable";
      const res = await linkFirebaseFriendByCode(services.db, authUserId, code);
      if (res.error) return res.error;
      await reloadCloudState(authUser);
      return null;
    }
    return "Sign in to Firebase to link friends across devices.";
  }

  async function handleSendNudge(friend: UserProfile, message: string) {
    const nowIso = new Date().toISOString();
    if (isCloudActive && authUserId) {
      const services = getFirebaseServices();
      if (services) {
        await addDoc(collection(services.db, "nudges"), {
          sender_id: authUserId,
          recipient_id: friend.id,
          participants: [authUserId, friend.id],
          message,
          kind: "nudge",
          created_at: nowIso,
        });
        void sendWebPushToUser(friend.id, services.db, {
          title: `Nudge from ${state.profile.display_name}!`,
          message,
        });
      }
    }
    showToast(`Nudged ${friend.display_name}!`);
  }

  async function handleAssignFriendTask(
    friend: UserProfile,
    title: string,
    requireProof: boolean
  ) {
    const nowIso = new Date().toISOString();
    const dueAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    if (isCloudActive && authUserId) {
      const services = getFirebaseServices();
      if (services) {
        await addDoc(collection(services.db, "reminders"), {
          owner_id: authUserId,
          assignee_id: friend.id,
          escalation_buddy_id: authUserId,
          visible_to: buildVisibleTo(authUserId, friend.id, authUserId),
          title,
          context_tag: "Anytime",
          due_at: dueAt,
          status: "pending",
          snooze_count: 0,
          priority: requireProof ? "high" : "medium",
          nag_level: requireProof ? "critical" : "persistent",
          require_photo_proof: requireProof,
          created_at: nowIso,
        });
        await addDoc(collection(services.db, "nudges"), {
          sender_id: authUserId,
          recipient_id: friend.id,
          participants: [authUserId, friend.id],
          message: `${state.profile.display_name} assigned you: "${title}"`,
          kind: "nudge",
          created_at: nowIso,
        });
      }
    }
    showToast(`Assigned to ${friend.display_name}`);
  }

  async function handleInstallPwa() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  async function handleEnableNotifications() {
    unlockAudioEngine();
    if (!("Notification" in window)) {
      showToast("Notifications unsupported in this browser.");
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifGranted(perm === "granted");
    if (perm === "granted") {
      const services = getFirebaseServices();
      if (services && authUserId) {
        await subscribeAndSaveWebPush(authUserId, services.db);
      }
      showToast("Intense Push Alerts + Siren armed!");
      void triggerBrowserNotification(
        "ZeroForget Active",
        "You’ll receive intense priority alarms & friend nudges."
      );
    } else {
      showToast("Notification permission denied.");
    }
  }

  function handleTestIntenseAlarm() {
    unlockAudioEngine();
    setAlarmReminder({
      id: "test-intense-alarm",
      owner_id: state.profile.id,
      assignee_id: state.profile.id,
      title: "TEST: High Priority Siren & Live Photo Proof",
      raw_transcript: "Testing intense siren, vibration, voice, and live camera",
      context_tag: "Anytime",
      due_at: new Date().toISOString(),
      status: "pending",
      snooze_count: 0,
      priority: "high",
      nag_level: "critical",
      require_photo_proof: true,
      created_at: new Date().toISOString(),
    });
  }

  // Require Login immediately when Firebase is configured and user is signed out
  if (hydrated && firebaseConfigured && !authUser) {
    return <LoginScreen onSuccess={() => void refreshConfigAndSession()} />;
  }

  return (
    <div className="min-h-screen bg-zinc-950 pb-36 text-zinc-100">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-zinc-950 shadow-md shadow-amber-500/20">
              <Flame className="h-5 w-5 fill-current" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-white">
                ZeroForget
              </h1>
              <p className="text-[11px] text-zinc-400">
                {state.profile.display_name} •{" "}
                {isCloudActive ? "Cloud Synced" : "Local Mode"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {installPrompt && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="inline-flex items-center gap-1 rounded-xl bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25"
              >
                <Download className="h-3.5 w-3.5" />
                Install
              </button>
            )}
            <button
              type="button"
              onClick={handleEnableNotifications}
              className="relative rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-zinc-300 hover:border-zinc-700 hover:text-white"
              title="Enable Push Alerts"
            >
              <BellRing className="h-4 w-4" />
              {notifGranted && (
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-emerald-400" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-amber-500/50"
            >
              <Cloud
                className={`h-3.5 w-3.5 ${
                  isCloudActive ? "text-emerald-400" : "text-amber-400"
                }`}
              />
              Account
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-2xl px-4 pt-5">
        {!hydrated ? (
          <div className="space-y-3 pt-2">
            {[1, 2, 3].map((k) => (
              <div
                key={k}
                className="h-28 animate-pulse rounded-3xl border border-zinc-800 bg-zinc-900/60"
              />
            ))}
          </div>
        ) : (
          <>
            <AiAssistantPanel state={state} />

            {activeTab === "reminders" && (
              <RemindersTab
                currentUserId={state.profile.id}
                reminders={state.reminders}
                friends={state.friends}
                onSnooze={handleSnoozeReminder}
                onComplete={handleCompleteReminderClick}
                onDelete={(id) => void handleDeleteReminder(id)}
                onTriggerAlarm={(rem) => setAlarmReminder(rem)}
                onEscalate={(rem) => void handleEscalateReminder(rem)}
              />
            )}

            {activeTab === "vault" && (
              <VaultTab
                items={state.vaultItems}
                onQuickAdd={(item) => void handleQuickAddVault(item)}
                onDelete={(id) => void handleDeleteVault(id)}
              />
            )}

            {activeTab === "circle" && (
              <CircleDailyTab
                profile={state.profile}
                friends={state.friends}
                dailyChecks={state.dailyChecks}
                recurringReminders={recurringReminders}
                nudges={state.nudges}
                nowMs={nowMs}
                onCompleteDailyCheck={handleCompleteDailyClick}
                onAddDailyCheck={(item) => void handleAddDailyCheck(item)}
                onSnoozeRecurring={handleSnoozeReminder}
                onCompleteRecurring={handleCompleteReminderClick}
                onDeleteRecurring={(id) => void handleDeleteReminder(id)}
                onDeleteDailyCheck={(id) => void handleDeleteDailyCheck(id)}
                onTriggerAlarm={(rem) => setAlarmReminder(rem)}
                onQuickPreset={(preset) => void handleQuickPreset(preset)}
                onLinkFriend={handleLinkFriend}
                onSendNudge={(friend, msg) => void handleSendNudge(friend, msg)}
                onAssignReminderToFriend={(friend, title, proof) =>
                  void handleAssignFriendTask(friend, title, proof)
                }
              />
            )}
          </>
        )}
      </main>

      {toast && (
        <div className="fixed left-1/2 top-16 z-50 -translate-x-1/2 rounded-full border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-white shadow-xl">
          {toast}
        </div>
      )}

      {/* Floating Universal Voice / Text Capture Button + 3-Tab Bottom Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-800/90 bg-zinc-950/95 pb-safe backdrop-blur-md">
        <div className="mx-auto max-w-2xl px-4">
          <div className="-mt-6 mb-2 flex justify-center">
            <button
              type="button"
              onClick={() => setCaptureOpen(true)}
              className="flex items-center gap-2 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-5 py-3 text-sm font-extrabold text-zinc-950 shadow-xl shadow-amber-500/30 transition hover:scale-[1.02] active:scale-[0.98]"
            >
              <Mic className="h-4 w-4" />
              Speak Tanglish / Add
              <Plus className="h-4 w-4" />
            </button>
          </div>

          <nav className="grid grid-cols-3 gap-1 pb-2">
            <button
              type="button"
              onClick={() => setActiveTab("reminders")}
              className={`flex flex-col items-center gap-0.5 rounded-2xl py-2 text-[11px] font-bold transition ${
                activeTab === "reminders"
                  ? "text-amber-400"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <div className="relative">
                <Bell className="h-5 w-5" />
                {pendingCount > 0 && (
                  <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                    {pendingCount}
                  </span>
                )}
              </div>
              Reminders
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("vault")}
              className={`flex flex-col items-center gap-0.5 rounded-2xl py-2 text-[11px] font-bold transition ${
                activeTab === "vault"
                  ? "text-amber-400"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <Vault className="h-5 w-5" />
              Memory Vault
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("circle")}
              className={`flex flex-col items-center gap-0.5 rounded-2xl py-2 text-[11px] font-bold transition ${
                activeTab === "circle"
                  ? "text-amber-400"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              <div className="relative">
                <Users className="h-5 w-5" />
                {dueRecurringCount > 0 && (
                  <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-sky-500 px-1 text-[9px] font-bold text-zinc-950">
                    {dueRecurringCount}
                  </span>
                )}
              </div>
              Circle &amp; Daily
            </button>
          </nav>
        </div>
      </div>

      <UniversalCaptureModal
        open={captureOpen}
        friends={state.friends}
        geminiConfigured={geminiConfigured}
        onClose={() => setCaptureOpen(false)}
        onSaveParsed={handleSaveParsed}
      />

      <CameraProofModal
        open={Boolean(proofTarget)}
        taskTitle={proofTarget?.item.title ?? ""}
        onClose={() => setProofTarget(null)}
        onConfirmPhoto={async (dataUrl) => {
          if (!proofTarget) return;
          if (proofTarget.kind === "reminder") {
            await finalizeReminderComplete(proofTarget.item, dataUrl);
          } else {
            await finalizeDailyCheckComplete(proofTarget.item, dataUrl);
          }
        }}
      />

      <AlarmTakeoverModal
        reminder={alarmReminder}
        buddy={state.friends.find(
          (f) => f.id === alarmReminder?.escalation_buddy_id
        )}
        onSnooze={(rem, mins) => void handleSnoozeReminder(rem, mins)}
        onComplete={(rem) => handleCompleteReminderClick(rem)}
        onEscalate={(rem) => void handleEscalateReminder(rem)}
      />

      <AuthAndSetupModal
        open={setupOpen}
        firebaseConfigured={firebaseConfigured}
        geminiConfigured={geminiConfigured}
        isSignedIn={Boolean(authUserId)}
        userEmail={authEmail}
        onClose={() => setSetupOpen(false)}
        onAuthChanged={() => void refreshConfigAndSession()}
        onTestAlarm={handleTestIntenseAlarm}
      />
    </div>
  );
}
