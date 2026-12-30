"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Activity, KeyRound, Mail, RefreshCw } from "lucide-react";
import { Button, Input } from "@/components/ui/primitives";

export default function ResetPasswordPage() {
  const [step, setStep] = useState<"request" | "confirm">("request");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [devOtpHint, setDevOtpHint] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setDevOtpHint("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as {
        message?: string;
        devOtp?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Request failed.");
        return;
      }
      setMessage(data.message || "A 6-digit password reset OTP has been sent.");
      if (data.devOtp) {
        setDevOtpHint(data.devOtp);
        setOtp(data.devOtp);
      }
      setStep("confirm");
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
        body: JSON.stringify({ email, purpose: "RESET_PASSWORD" }),
      });
      const data = (await res.json()) as { message?: string; devOtp?: string; error?: string };
      if (!res.ok) {
        setError(data.error || "Could not resend OTP.");
        return;
      }
      setMessage(data.message || "A new 6-digit OTP has been sent.");
      if (data.devOtp) {
        setDevOtpHint(data.devOtp);
        setOtp(data.devOtp);
      }
    } finally {
      setResending(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp: otp.trim(), password }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setError(data.error || "Failed to update password.");
        return;
      }
      setDevOtpHint("");
      setMessage(data.message || "Password reset complete!");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen tw-canvas flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-400 flex items-center justify-center">
              <Activity className="w-5 h-5 text-slate-950 stroke-[2.5]" />
            </div>
            <span className="text-xl font-bold tracking-tight tw-text-primary">
              TECH <span className="text-blue-400">WATCH</span>
            </span>
          </Link>
          <p className="text-sm tw-text-secondary">
            {step === "request" ? "Password recovery via email OTP" : "Enter your 6-digit OTP & new password"}
          </p>
        </div>

        <div className="tw-surface rounded-2xl p-6 space-y-4">
          {message && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-400">
              {message}
            </div>
          )}
          {devOtpHint && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
              Dev mode preview (add <code>RESEND_API_KEY</code> in <code>.env</code> for live email):{" "}
              <strong className="font-mono">{devOtpHint}</strong>
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-400">
              {error}
            </div>
          )}

          {step === "request" ? (
            <form onSubmit={handleRequest} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium tw-text-secondary">Account email</label>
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
              <Button type="submit" disabled={loading} className="w-full">
                {loading ? "Sending OTP…" : "Send Reset OTP"}
              </Button>
              <button
                type="button"
                onClick={() => setStep("confirm")}
                className="w-full text-xs text-blue-400 hover:underline cursor-pointer"
              >
                Already received a 6-digit OTP?
              </button>
            </form>
          ) : (
            <form onSubmit={handleConfirm} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium tw-text-secondary">Account email</label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium tw-text-secondary">6-digit OTP code</label>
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
              <div className="space-y-1.5">
                <label className="text-xs font-medium tw-text-secondary">New password</label>
                <Input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 chars, letter & number"
                />
              </div>
              <Button type="submit" disabled={loading || otp.length !== 6} className="w-full">
                {loading ? "Updating…" : "Verify OTP & Reset Password"}
              </Button>
              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => setStep("request")}
                  className="tw-text-muted hover:tw-text-primary cursor-pointer"
                >
                  Change email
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
            <Link href="/login" className="text-blue-400 hover:underline">
              Back to Sign In
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
