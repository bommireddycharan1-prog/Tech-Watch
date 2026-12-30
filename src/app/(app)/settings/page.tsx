"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Lock, Moon, Save, Sun } from "lucide-react";
import { Button, Card, EmptyState, Input, PageHeader, Select } from "@/components/ui/primitives";
import { MobileAppCard } from "@/components/pwa/MobileAppCard";
import { AIKeysManager } from "@/components/settings/AIKeysManager";
import { useApp } from "@/components/providers/AppProviders";

export default function SettingsPage() {
  const { user, theme, setTheme, toast } = useApp();
  const [briefingFrequency, setBriefingFrequency] = useState("daily");
  const [inAppNotifications, setInAppNotifications] = useState(true);
  const [notifySecurityAlerts, setNotifySecurityAlerts] = useState(true);
  const [notifyPriceChanges, setNotifyPriceChanges] = useState(true);
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  useEffect(() => {
    if (!user) return;
    fetch("/api/preferences", { cache: "no-store" })
      .then((r) => r.json())
      .then((p) => {
        if (p.briefingFrequency) setBriefingFrequency(p.briefingFrequency);
        if (typeof p.inAppNotifications === "boolean") setInAppNotifications(p.inAppNotifications);
        if (typeof p.notifySecurityAlerts === "boolean") setNotifySecurityAlerts(p.notifySecurityAlerts);
        if (typeof p.notifyPriceChanges === "boolean") setNotifyPriceChanges(p.notifyPriceChanges);
      })
      .catch(() => {});
  }, [user]);

  const savePrefs = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          theme,
          briefingFrequency,
          inAppNotifications,
          notifySecurityAlerts,
          notifyPriceChanges,
        }),
      });
      if (res.ok) toast({ type: "success", title: "Preferences saved" });
      else toast({ type: "error", title: "Failed to save preferences" });
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      toast({ type: "success", title: "Password updated" });
      setCurrentPassword("");
      setNewPassword("");
    } else {
      toast({ type: "error", title: d.error || "Password update failed" });
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader
        eyebrow="Settings"
        title="Appearance & Preferences"
        description="Customize your theme, alert preferences, and account security."
      />

      <Card className="p-6 space-y-4">
        <h2 className="text-sm font-semibold tw-text-primary">Color Theme</h2>
        <div className="flex gap-3">
          <Button variant={theme === "dark" ? "primary" : "secondary"} onClick={() => setTheme("dark")}>
            <Moon className="w-4 h-4" /> Dark Mode
          </Button>
          <Button variant={theme === "light" ? "primary" : "secondary"} onClick={() => setTheme("light")}>
            <Sun className="w-4 h-4" /> Light Mode
          </Button>
        </div>
      </Card>

      <MobileAppCard />
      <AIKeysManager />

      {!user ? (
        <EmptyState
          icon={<Lock className="w-6 h-6" />}
          title="Sign in for account settings"
          description="Notification preferences and password management require an account."
          action={<Link href="/login"><Button>Sign In</Button></Link>}
        />
      ) : (
        <>
          <Card className="p-6 space-y-4">
            <h2 className="text-sm font-semibold tw-text-primary">Briefings & Notifications</h2>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-4">
                <span className="tw-text-secondary">Briefing Frequency</span>
                <Select value={briefingFrequency} onChange={(e) => setBriefingFrequency(e.target.value)}>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="off">Off</option>
                </Select>
              </div>
              {[
                { label: "In-app notifications", val: inAppNotifications, set: setInAppNotifications },
                { label: "Security vulnerability alerts", val: notifySecurityAlerts, set: setNotifySecurityAlerts },
                { label: "AI pricing & quota change alerts", val: notifyPriceChanges, set: setNotifyPriceChanges },
              ].map((row) => (
                <label key={row.label} className="flex items-center justify-between gap-4 cursor-pointer">
                  <span className="tw-text-secondary">{row.label}</span>
                  <input
                    type="checkbox"
                    checked={row.val}
                    onChange={(e) => row.set(e.target.checked)}
                    className="w-4 h-4 accent-blue-600"
                  />
                </label>
              ))}
            </div>
            <Button onClick={savePrefs} disabled={saving}>
              <Save className="w-4 h-4" /> {saving ? "Saving…" : "Save Preferences"}
            </Button>
          </Card>

          <Card className="p-6 space-y-4">
            <h2 className="text-sm font-semibold tw-text-primary">Change Password</h2>
            <form onSubmit={changePassword} className="space-y-3">
              <Input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Current password" />
              <Input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password (min 8 chars, letter & number)" />
              <Button type="submit" variant="secondary">Update Password</Button>
            </form>
          </Card>
        </>
      )}
    </div>
  );
}
