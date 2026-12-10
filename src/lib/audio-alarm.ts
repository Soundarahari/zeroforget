"use client";

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

export function unlockAudioEngine() {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => undefined);
  }
}

export function playAlarmChime(intense = true) {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => undefined);
    }

    const pattern = intense
      ? [
          { freq: 987.77, dur: 0.16, delay: 0 },
          { freq: 1318.51, dur: 0.16, delay: 0.17 },
          { freq: 987.77, dur: 0.16, delay: 0.34 },
          { freq: 1567.98, dur: 0.28, delay: 0.51 },
        ]
      : [
          { freq: 587.33, dur: 0.15, delay: 0 },
          { freq: 880, dur: 0.2, delay: 0.16 },
        ];

    pattern.forEach(({ freq, dur, delay }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = intense ? "sawtooth" : "triangle";
      osc.frequency.value = freq;

      const start = ctx.currentTime + delay;
      const peak = intense ? 0.35 : 0.18;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  } catch {
    // Ignore autoplay blocks
  }
}

export function triggerVibration(intense = true) {
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  try {
    navigator.vibrate(
      intense ? [450, 150, 450, 150, 750] : [250, 100, 250]
    );
  } catch {
    // ignore
  }
}

export function stopVibration() {
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) return;
  try {
    navigator.vibrate(0);
  } catch {
    // ignore
  }
}

export function speakReminderAloud(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-IN";
    utterance.rate = 1.0;
    utterance.pitch = 1.08;
    utterance.volume = 1.0;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Speech synthesis unavailable
  }
}

export function startIntenseAlarmLoop(
  spokenText: string,
  intense = true
): () => void {
  let stopped = false;

  const firePulse = () => {
    if (stopped) return;
    playAlarmChime(intense);
    triggerVibration(intense);
  };

  firePulse();
  speakReminderAloud(spokenText);

  const sirenInterval = setInterval(firePulse, intense ? 1800 : 3200);
  const voiceInterval = setInterval(() => {
    if (!stopped) speakReminderAloud(spokenText);
  }, 9000);

  return () => {
    stopped = true;
    clearInterval(sirenInterval);
    clearInterval(voiceInterval);
    stopVibration();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  };
}

export function updateAppBadgeCount(count: number) {
  if (typeof navigator === "undefined") return;
  const nav = navigator as Navigator & {
    setAppBadge?: (n?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (count > 0 && nav.setAppBadge) {
      void nav.setAppBadge(count);
    } else if (nav.clearAppBadge) {
      void nav.clearAppBadge();
    }
  } catch {
    // Ignore unsupported badge API
  }
}

export async function triggerBrowserNotification(
  title: string,
  body: string,
  reminderId?: string
) {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;

  try {
    const options = {
      body,
      icon: "/icon-192.svg",
      badge: "/icon-192.svg",
      tag: reminderId ? `zeroforget-rem-${reminderId}` : `zeroforget-${Date.now()}`,
      renotify: true,
      requireInteraction: true,
      vibrate: [450, 150, 450, 150, 750],
      data: {
        url: reminderId ? `/?alarm=${encodeURIComponent(reminderId)}` : "/",
        reminderId,
      },
    } as NotificationOptions;

    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(title, options);
      return;
    }
    new Notification(title, { body, icon: "/icon-192.svg" });
  } catch {
    // Ignore notification errors
  }
}
