"use client";
import { useSyncExternalStore } from "react";

type Offline = "working" | "ready" | "insecure" | "unavailable";
let status: Offline = "working";
let waiting: ServiceWorker | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };
export const useOffline = () => useSyncExternalStore(subscribe, () => status, () => "working" as Offline);
export const useUpdate = () => useSyncExternalStore(subscribe, () => waiting, () => null);

export function applyUpdate() {
  navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
  waiting?.postMessage("activate");
}

export async function startOffline() {
  const set = (s: Offline) => { status = s; emit(); };
  if (!window.isSecureContext) return set("insecure");
  if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return set("unavailable");
  try {
    const reg = await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
    const watch = (sw: ServiceWorker | null) => {
      if (!sw) return;
      const check = () => {
        // A finished worker with an older one still in charge is an update; otherwise it is the first install.
        if (sw.state === "installed" && navigator.serviceWorker.controller) { waiting = sw; emit(); }
        if (sw.state === "redundant" && !reg.active) set("unavailable");
      };
      check();
      sw.addEventListener("statechange", check);
    };
    watch(reg.waiting);
    watch(reg.installing);
    reg.addEventListener("updatefound", () => watch(reg.installing));
    // Installed apps can stay open for days, so look for updates when reopened.
    document.addEventListener("visibilitychange", () => { if (!document.hidden) reg.update().catch(() => {}); });
    await navigator.serviceWorker.ready;
    set("ready");
  } catch {
    set("unavailable");
  }
}
