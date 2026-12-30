"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, ArrowRight, KeyRound, Lock, Mail, RefreshCw } from "lucide-react";
import { Button, Input } from "@/components/ui/primitives";
import { useApp } from "@/components/providers/AppProviders";

export default function LoginPage() {
  const router = useRouter();
  const { refreshAuth, toast } = useApp();
  const [step, setStep] = useState<"login" | "verify">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [info, setInfo] = useState("");
  const [devOtpHint, setDevOtpHint] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as {
        error?: string;
        requiresVerification?: boolean;
        email?: string;
      };
      if (!res.ok) {
        if (data.requiresVerification) {
          setEmail(data.email || email);
          setInfo(data.error || "Please verify your email with the 6-digit OTP.");
          setStep("verify");
          return;
        }
        setError(data.error || "Invalid credentials.");
        return;
      }
      await refreshAuth();
      toast({ type: "success", title: "Welcome back to TECH WATCH" });
      router.push("/");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp: otp.trim() }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Invalid OTP code.");
        return;
      }
      await refreshAuth();
      toast({ type: "success", title: "Email verified!", message: "Welcome to TECH WATCH." });
      router.push("/");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError("");
    setResending(true);
    try {
      const res = await fetch("/api/auth/resend-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, purpose: "VERIFY_EMAIL" }),
      });
      const data = (await res.json()) as { message?: string; error?: string; devOtp?: string };
      if (!res.ok) {
        setError(data.error || "Could not resend OTP.");
        return;
      }
      setInfo(data.message || "A new verification code has been issued.");
      if (data.devOtp) {
        setDevOtpHint(data.devOtp);
        setOtp(data.devOtp);
      }
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="min-h-screen tw-canvas flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-blue-500/20">
              <Activity className="w-5 h-5 text-slate-950 stroke-[2.5]" />
            </div>
            <span className="text-xl font-bold tracking-tight tw-text-primary">
              TECH <span className="text-blue-400">WATCH</span>
            </span>
          </Link>
          <p className="text-sm tw-text-secondary">
            {step === "login"
              ? "Sign in to access watchlists, research agents, and alerts."
              : "Complete email verification to sign in."}
          </p>
        </div>

        <div className="tw-surface rounded-2xl p-6 sm:p-7 space-y-4">
          {info && (
            <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/30 text-xs text-blue-300">
              {info}
            </div>
          )}
          {devOtpHint && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
              Dev mode preview: <strong className="font-mono">{devOtpHint}</strong>
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
              {error}
            </div>
          )}

          {step === "login" ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium tw-text-secondary">Email address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 tw-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium tw-text-secondary">Password</label>
                  <Link href="/reset-password" className="text-[11px] text-blue-400 hover:underline">
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 tw-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="pl-9"
                  />
                </div>
              </div>

              <Button type="submit" disabled={loading} className="w-full" size="lg">
                {loading ? "Signing in…" : "Sign In"}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium tw-text-secondary">6-digit verification OTP</label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 tw-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    required
                    inputMode="numeric"
                    maxLength={6}
                    pattern="\d{6}"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="123456"
                    className="pl-9 font-mono text-base tracking-[0.35em]"
                  />
                </div>
              </div>

              <Button type="submit" disabled={loading || otp.length !== 6} className="w-full" size="lg">
                {loading ? "Verifying…" : "Verify & Sign In"}
              </Button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => setStep("login")}
                  className="tw-text-muted hover:tw-text-primary cursor-pointer"
                >
                  Back to login
                </button>
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resending}
                  className="text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${resending ? "animate-spin" : ""}`} />
                  {resending ? "Sending…" : "Resend OTP"}
                </button>
              </div>
            </form>
          )}

          <p className="text-xs text-center tw-text-secondary pt-2">
            Don&apos;t have an account?{" "}
            <Link href="/register" className="text-blue-400 font-medium hover:underline">
              Create one
            </Link>
          </p>
        </div>

        <p className="text-center text-xs tw-text-muted">
          <Link href="/" className="hover:tw-text-primary transition">
            ← Continue exploring public intelligence
          </Link>
        </p>
      </div>
    </div>
  );
}
