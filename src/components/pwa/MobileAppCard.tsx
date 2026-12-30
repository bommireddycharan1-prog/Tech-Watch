"use client";

import React, { useEffect, useState } from "react";
import { Bell, BellOff, Download, Send, Smartphone } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { useApp } from "@/components/providers/AppProviders";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function MobileAppCard() {
  const { user, toast } = useApp();
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [pushConfigured, setPushConfigured] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(display-mode: standalone)").matches) {
      setIsInstalled(true);
    }

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);

    fetch("/api/push/public-key", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { configured?: boolean }) => setPushConfigured(Boolean(d.configured)))
      .catch(() => {});

    if ("serviceWorker" in navigator && "PushManager" in window) {
      navigator.serviceWorker.ready
        .then((reg) => reg.pushManager.getSubscription())
        .then((sub) => setSubscribed(Boolean(sub)))
        .catch(() => {});
    }

    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) {
      toast({
        type: "info",
        title: "Install manually",
        message: "On Android Chrome tap ⋮ → Install app. On iPhone Safari tap Share → Add to Home Screen.",
      });
      return;
    }
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === "accepted") {
      setIsInstalled(true);
      setInstallPrompt(null);
      toast({ type: "success", title: "TECH WATCH installed!" });
    }
  };

  const handleEnablePush = async () => {
    if (!user) {
      toast({ type: "info", title: "Sign in required", message: "Sign in to enable mobile push alerts." });
      return;
    }
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      toast({ type: "warning", title: "Push not supported on this browser" });
      return;
    }

    setBusy(true);
    try {
      const keyRes = await fetch("/api/push/public-key", { cache: "no-store" });
      const { configured, publicKey } = (await keyRes.json()) as {
        configured?: boolean;
        publicKey?: string | null;
      };
      if (!configured || !publicKey) {
        toast({
          type: "warning",
          title: "Server VAPID keys missing",
          message: "Add VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in Render Environment.",
        });
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        toast({ type: "warning", title: "Notification permission denied" });
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });

      if (res.ok) {
        setSubscribed(true);
        toast({ type: "success", title: "Mobile push notifications enabled!" });
      } else {
        toast({ type: "error", title: "Failed to save subscription" });
      }
    } catch {
      toast({ type: "error", title: "Could not enable push notifications" });
    } finally {
      setBusy(false);
    }
  };

  const handleDisablePush = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setSubscribed(false);
      toast({ type: "info", title: "Mobile push notifications disabled" });
    } finally {
      setBusy(false);
    }
  };

  const handleTestPush = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const d = (await res.json()) as { sent?: number; error?: string };
      if (!res.ok) {
        toast({ type: "error", title: d.error || "Test push failed" });
        return;
      }
      toast({
        type: d.sent ? "success" : "warning",
        title: d.sent ? "Test alert sent!" : "No active device subscriptions",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-cyan-400" />
          <h2 className="text-sm font-semibold tw-text-primary">Mobile App & Push Notifications</h2>
        </div>
        <div className="flex gap-1.5">
          <Badge tone={isInstalled ? "emerald" : "blue"}>
            {isInstalled ? "Installed" : "PWA Ready"}
          </Badge>
          <Badge tone={subscribed ? "emerald" : pushConfigured ? "cyan" : "amber"}>
            {subscribed ? "Push Active" : pushConfigured ? "Push Ready" : "Needs VAPID Keys"}
          </Badge>
        </div>
      </div>

      <p className="text-xs tw-text-secondary">
        Install <strong>TECH WATCH</strong> as a standalone app on Android, iPhone, or Desktop and receive real OS-level notifications for critical CVEs, AI pricing/quota changes, and agent matches.
      </p>

      <div className="flex flex-wrap gap-2.5">
        {!isInstalled && (
          <Button variant="secondary" onClick={handleInstall}>
            <Download className="w-4 h-4" /> Install App
          </Button>
        )}

        {subscribed ? (
          <>
            <Button variant="outline" onClick={handleTestPush} disabled={busy}>
              <Send className="w-4 h-4" /> Send Test Push
            </Button>
            <Button variant="ghost" onClick={handleDisablePush} disabled={busy}>
              <BellOff className="w-4 h-4 text-rose-400" /> Disable Push
            </Button>
          </>
        ) : (
          <Button onClick={handleEnablePush} disabled={busy || !user}>
            <Bell className="w-4 h-4" /> Enable Mobile Push
          </Button>
        )}
      </div>
    </Card>
  );
}
