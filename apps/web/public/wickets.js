// This worker handles notifications only. It never intercepts match traffic.
self.addEventListener("push", event => {
  const { matchId, seq, body } = event.data.json();
  event.waitUntil(self.registration.showNotification("Wicket! · Krikbuzz Live", {
    body, tag: `wicket-${matchId}-${seq}`, data: { matchId }
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const { matchId } = event.notification.data;
  const target = new URL("/", self.location.origin);
  target.searchParams.set("match", matchId);
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const tab of tabs) {
      const url = new URL(tab.url);
      if (url.pathname === "/" && (url.searchParams.get("match") || "demo") === matchId) {
        return tab.focus();
      }
    }
    return self.clients.openWindow(target.href);
  })());
});
