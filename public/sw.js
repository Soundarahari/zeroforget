const CACHE_NAME = "zeroforget-shell-v2";
const SHELL_URLS = ["/", "/icon-192.svg", "/icon-512.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_URLS)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.pathname.startsWith("/api/")) return;

  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "ZeroForget Alarm!",
    body: "You have an urgent reminder waiting.",
    url: "/",
    reminderId: "",
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch {
    if (event.data) {
      payload.body = event.data.text();
    }
  }

  const targetUrl = payload.reminderId
    ? `/?alarm=${encodeURIComponent(payload.reminderId)}`
    : payload.url || "/";

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icon-192.svg",
      badge: "/icon-192.svg",
      tag: payload.reminderId ? `zeroforget-rem-${payload.reminderId}` : "zeroforget-alert",
      renotify: true,
      requireInteraction: true,
      vibrate: [500, 150, 500, 150, 800],
      data: { url: targetUrl, reminderId: payload.reminderId },
      actions: [
        { action: "open", title: "Open Alarm & Proof" },
      ],
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) || "/";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("navigate" in client) {
          return client.navigate(targetUrl).then((c) => (c ? c.focus() : client.focus()));
        }
        return client.focus();
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
