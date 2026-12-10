"use client";

import { doc, getDoc, setDoc, type Firestore } from "firebase/firestore";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function subscribeAndSaveWebPush(
  userId: string,
  db: Firestore | null
): Promise<boolean> {
  const vapidPublic = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!vapidPublic || typeof window === "undefined") return false;
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return false;

  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublic) as BufferSource,
      });
    }

    if (db && sub) {
      await setDoc(doc(db, "push_subscriptions", userId), {
        user_id: userId,
        subscription: sub.toJSON(),
        updated_at: new Date().toISOString(),
      });
    }
    return Boolean(sub);
  } catch (err) {
    console.warn("Push subscription skipped:", err);
    return false;
  }
}

export async function sendWebPushToUser(
  recipientId: string,
  db: Firestore | null,
  payload: { title: string; message: string; reminderId?: string }
) {
  if (!db) return;
  try {
    const snap = await getDoc(doc(db, "push_subscriptions", recipientId));
    if (!snap.exists()) return;
    const sub = snap.data().subscription;
    if (!sub) return;

    await fetch("/api/push/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        subscription: sub,
        ...payload,
      }),
    });
  } catch {
    // non-fatal
  }
}
