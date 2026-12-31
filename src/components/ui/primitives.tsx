"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { useScrollLock } from "@/lib/use-scroll-lock";
import { X } from "lucide-react";

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "outline";
  size?: "sm" | "md" | "lg";
}) {
  const variants = {
    primary: "bg-blue-600 hover:bg-blue-500 text-white shadow-sm shadow-blue-900/30",
    secondary: "bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface-hover)] tw-text-primary border border-[var(--border-subtle)]",
    outline: "bg-transparent border border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] tw-text-primary",
    ghost: "bg-transparent hover:bg-[var(--bg-surface-hover)] tw-text-secondary hover:tw-text-primary",
    danger: "bg-rose-600/90 hover:bg-rose-500 text-white",
  };
  const sizes = {
    sm: "px-2.5 py-1.5 text-xs rounded-lg gap-1.5",
    md: "px-3.5 py-2 text-sm rounded-lg gap-2",
    lg: "px-5 py-2.5 text-sm rounded-xl gap-2",
  };
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center font-medium transition disabled:opacity-50 disabled:pointer-events-none cursor-pointer",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
}

export function Card({
  className,
  hover = false,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { hover?: boolean }) {
  return (
    <div
      className={cn(
        "tw-surface rounded-2xl transition",
        hover && "tw-surface-hover",
        className
      )}
      {...props}
    />
  );
}

export function Badge({
  tone = "neutral",
  className,
  children,
}: {
  tone?: "neutral" | "blue" | "cyan" | "emerald" | "amber" | "rose" | "violet";
  className?: string;
  children: React.ReactNode;
}) {
  const tones = {
    neutral: "bg-slate-500/15 text-slate-300 border-slate-500/25 [data-theme=light]:text-slate-700",
    blue: "bg-blue-500/15 text-blue-400 border-blue-500/25",
    cyan: "bg-cyan-500/15 text-cyan-400 border-cyan-500/25",
    emerald: "bg-emerald-500/15 text-emerald-400 border-emerald-500/25",
    amber: "bg-amber-500/15 text-amber-400 border-amber-500/25",
    rose: "bg-rose-500/15 text-rose-400 border-rose-500/25",
    violet: "bg-violet-500/15 text-violet-400 border-violet-500/25",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border whitespace-nowrap",
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3.5 py-2 text-sm tw-text-primary placeholder:tw-text-muted focus:outline-none focus:border-blue-500/60 focus:ring-1 focus:ring-blue-500/40 transition",
        className
      )}
      {...props}
    />
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-sm tw-text-primary placeholder:tw-text-muted focus:outline-none focus:border-blue-500/60 focus:ring-1 focus:ring-blue-500/40 transition resize-y",
        className
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3 py-2 text-sm tw-text-primary focus:outline-none focus:border-blue-500/60 transition cursor-pointer",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "rounded-xl bg-slate-500/15 animate-pulse-subtle",
        className
      )}
    />
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="tw-surface rounded-2xl p-10 text-center flex flex-col items-center justify-center gap-3">
      <div className="w-12 h-12 rounded-2xl bg-blue-500/10 text-blue-400 flex items-center justify-center">
        {icon}
      </div>
      <h3 className="text-base font-semibold tw-text-primary">{title}</h3>
      <p className="text-sm tw-text-secondary max-w-md">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6 pb-4 border-b border-[var(--border-subtle)]">
      <div className="space-y-1.5 border-l-2 border-blue-500/70 pl-3.5">
        {eyebrow && (
          <p className="text-[11px] font-mono font-semibold uppercase tracking-widest text-blue-400">
            {eyebrow}
          </p>
        )}
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight tw-text-primary">
          {title}
        </h1>
        <p className="text-sm tw-text-secondary max-w-2xl">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sublabel,
  icon,
  tone = "blue",
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: React.ReactNode;
  tone?: "blue" | "cyan" | "emerald" | "amber" | "rose" | "violet";
}) {
  const iconColors = {
    blue: "bg-gradient-to-br from-blue-500/20 to-blue-600/10 text-blue-400 border border-blue-500/25",
    cyan: "bg-gradient-to-br from-cyan-500/20 to-cyan-600/10 text-cyan-400 border border-cyan-500/25",
    emerald: "bg-gradient-to-br from-emerald-500/20 to-emerald-600/10 text-emerald-400 border border-emerald-500/25",
    amber: "bg-gradient-to-br from-amber-500/20 to-amber-600/10 text-amber-400 border border-amber-500/25",
    rose: "bg-gradient-to-br from-rose-500/20 to-rose-600/10 text-rose-400 border border-rose-500/25",
    violet: "bg-gradient-to-br from-violet-500/20 to-violet-600/10 text-violet-400 border border-violet-500/25",
  };
  const stripeColors = {
    blue: "bg-gradient-to-r from-blue-500 to-cyan-400",
    cyan: "bg-gradient-to-r from-cyan-500 to-blue-400",
    emerald: "bg-gradient-to-r from-emerald-500 to-teal-400",
    amber: "bg-gradient-to-r from-amber-500 to-orange-400",
    rose: "bg-gradient-to-r from-rose-500 to-pink-400",
    violet: "bg-gradient-to-r from-violet-500 to-indigo-400",
  };
  return (
    <Card className="p-4 sm:p-5 flex flex-col gap-3 relative overflow-hidden tw-card-accent hover:-translate-y-0.5" hover>
      <span className={cn("absolute inset-x-0 top-0 h-[2px] opacity-70", stripeColors[tone])} />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono font-semibold uppercase tracking-wider tw-text-muted">{label}</span>
        <span className={cn("w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-sm", iconColors[tone])}>
          {icon}
        </span>
      </div>
      <div>
        <div className="text-3xl font-extrabold font-mono tracking-tight tw-text-primary tw-tabular">
          {value}
        </div>
        {sublabel && <p className="text-[11px] tw-text-secondary mt-1">{sublabel}</p>}
      </div>
    </Card>
  );
}

export function Modal({
  open,
  onClose,
  title,
  size = "lg",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  size?: "md" | "lg" | "xl";
  children: React.ReactNode;
}) {
  useScrollLock(open);

  if (!open) return null;
  const widths = { md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" };
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm overscroll-none"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={cn("tw-surface rounded-2xl w-full max-h-[88vh] flex flex-col overflow-hidden", widths[size])}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <h2 className="text-base font-semibold tw-text-primary">{title}</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-hover)] tw-text-secondary cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>
  );
}
