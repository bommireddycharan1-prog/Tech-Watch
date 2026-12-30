"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from "lucide-react";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: "USER" | "ANALYST" | "ADMIN";
  avatarUrl?: string | null;
}

interface ToastItem {
  id: string;
  type: "success" | "error" | "info" | "warning";
  title: string;
  message?: string;
}

interface AppContextValue {
  theme: "dark" | "light";
  toggleTheme: () => void;
  setTheme: (t: "dark" | "light") => void;
  user: AuthUser | null;
  authLoading: boolean;
  unreadCount: number;
  refreshAuth: () => Promise<void>;
  setUnreadCount: React.Dispatch<React.SetStateAction<number>>;
  toast: (t: Omit<ToastItem, "id">) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<"dark" | "light">("dark");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const applyTheme = useCallback((t: "dark" | "light") => {
    setThemeState(t);
    document.documentElement.setAttribute("data-theme", t);
    try {
      localStorage.setItem("tw-theme", t);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    applyTheme(theme === "dark" ? "light" : "dark");
    if (user) {
      fetch("/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: theme === "dark" ? "light" : "dark" }),
      }).catch(() => {});
    }
  }, [theme, applyTheme, user]);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          user: AuthUser | null;
          preferences?: { theme?: "dark" | "light" } | null;
          unreadNotifications?: number;
        };
        setUser(data.user);
        setUnreadCount(data.unreadNotifications ?? 0);
        if (data.preferences?.theme === "light" || data.preferences?.theme === "dark") {
          applyTheme(data.preferences.theme);
        }
      }
    } catch {
      // keep existing state
    } finally {
      setAuthLoading(false);
    }
  }, [applyTheme]);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("tw-theme");
      if (stored === "light" || stored === "dark") {
        applyTheme(stored);
      }
    } catch {
      // ignore
    }
    refreshAuth();
  }, [applyTheme, refreshAuth]);

  const toast = useCallback((t: Omit<ToastItem, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...t, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  };

  return (
    <AppContext.Provider
      value={{
        theme,
        toggleTheme,
        setTheme: applyTheme,
        user,
        authLoading,
        unreadCount,
        refreshAuth,
        setUnreadCount,
        toast,
      }}
    >
      {children}
      {/* Toast container */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-full max-w-sm pointer-events-none px-4 sm:px-0">
        {toasts.map((item) => {
          const Icon =
            item.type === "success"
              ? CheckCircle2
              : item.type === "error"
                ? XCircle
                : item.type === "warning"
                  ? AlertTriangle
                  : Info;
          const color =
            item.type === "success"
              ? "text-emerald-400 border-emerald-500/30"
              : item.type === "error"
                ? "text-rose-400 border-rose-500/30"
                : item.type === "warning"
                  ? "text-amber-400 border-amber-500/30"
                  : "text-blue-400 border-blue-500/30";
          return (
            <div
              key={item.id}
              className={`pointer-events-auto tw-surface rounded-xl p-3.5 flex items-start gap-3 border ${color}`}
            >
              <Icon className="w-4 h-4 mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium tw-text-primary">{item.title}</p>
                {item.message && (
                  <p className="text-xs tw-text-secondary mt-0.5">{item.message}</p>
                )}
              </div>
              <button
                onClick={() => dismissToast(item.id)}
                className="tw-text-muted hover:tw-text-primary cursor-pointer"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProviders");
  return ctx;
}
