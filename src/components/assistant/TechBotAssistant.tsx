"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Mic, Pause, Play, Square, Volume2, VolumeX } from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";

type RobotExpression =
  | "idle"
  | "listening"
  | "thinking"
  | "talking"
  | "happy"
  | "warning"
  | "walking";

interface HistoryTurn {
  role: "user" | "assistant";
  content: string;
}

interface SpeechRecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<{
    isFinal?: boolean;
    length: number;
    [index: number]: { transcript: string };
  }>;
}

interface SpeechRecognitionErrorEvent {
  error?: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

const ROAM_SPOTS = [
  { bottom: 24, right: 24 },
  { bottom: 24, right: 120 },
  { bottom: 92, right: 24 },
  { bottom: 24, right: 210 },
];

const LANG_OPTIONS = [
  { code: "en-US", label: "EN" },
  { code: "te-IN", label: "TE" },
  { code: "hi-IN", label: "HI" },
  { code: "ta-IN", label: "TA" },
];

function MiniRobotSvg({ expression, size = 64 }: { expression: RobotExpression; size?: number }) {
  const eyeColor =
    expression === "listening"
      ? "#10b981"
      : expression === "thinking"
        ? "#f59e0b"
        : expression === "warning"
          ? "#f43f5e"
          : expression === "happy"
            ? "#34d399"
            : "#38bdf8";

  const antennaColor =
    expression === "listening" ? "#10b981" : expression === "talking" ? "#22d3ee" : "#3b82f6";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={
        expression === "walking"
          ? "animate-bounce"
          : expression === "talking"
            ? "drop-shadow-[0_0_16px_rgba(34,211,238,0.65)]"
            : expression === "listening"
              ? "drop-shadow-[0_0_16px_rgba(16,185,129,0.65)]"
              : "drop-shadow-[0_8px_18px_rgba(0,0,0,0.45)]"
      }
    >
      <line x1="32" y1="5" x2="32" y2="14" stroke={antennaColor} strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="5" r="4" fill={antennaColor}>
        {(expression === "listening" || expression === "talking") && (
          <animate attributeName="r" values="3;6;3" dur="0.9s" repeatCount="indefinite" />
        )}
      </circle>
      <rect x="6" y="25" width="6" height="14" rx="3" fill="#1e293b" stroke={eyeColor} strokeWidth="1.5" />
      <rect x="52" y="25" width="6" height="14" rx="3" fill="#1e293b" stroke={eyeColor} strokeWidth="1.5" />
      <rect x="11" y="14" width="42" height="34" rx="12" fill="#0f172a" stroke={eyeColor} strokeWidth="2.5" />
      <rect x="16" y="21" width="32" height="18" rx="6" fill="#070b14" />
      {expression === "happy" ? (
        <>
          <path d="M21 32 Q25 26 29 32" fill="none" stroke={eyeColor} strokeWidth="3" strokeLinecap="round" />
          <path d="M35 32 Q39 26 43 32" fill="none" stroke={eyeColor} strokeWidth="3" strokeLinecap="round" />
        </>
      ) : expression === "thinking" ? (
        <>
          <circle cx="24" cy="30" r="3" fill={eyeColor}>
            <animate attributeName="cx" values="22;27;22" dur="1.4s" repeatCount="indefinite" />
          </circle>
          <circle cx="40" cy="30" r="3" fill={eyeColor}>
            <animate attributeName="cx" values="38;43;38" dur="1.4s" repeatCount="indefinite" />
          </circle>
        </>
      ) : (
        <>
          <rect
            x="21"
            y={expression === "listening" ? "25" : "27"}
            width="7"
            height={expression === "listening" ? "10" : "7"}
            rx="3.5"
            fill={eyeColor}
          />
          <rect
            x="36"
            y={expression === "listening" ? "25" : "27"}
            width="7"
            height={expression === "listening" ? "10" : "7"}
            rx="3.5"
            fill={eyeColor}
          />
        </>
      )}
      <rect
        x="23"
        y="42.5"
        width="18"
        height="2.5"
        rx="1.25"
        fill={eyeColor}
        opacity={expression === "talking" ? "1" : "0.45"}
      >
        {expression === "talking" && (
          <animate attributeName="width" values="10;22;10" dur="0.55s" repeatCount="indefinite" />
        )}
      </rect>
      <rect x="19" y="51" width="10" height="5.5" rx="2.75" fill="#1e293b" stroke={eyeColor} strokeWidth="1.2" />
      <rect x="35" y="51" width="10" height="5.5" rx="2.75" fill="#1e293b" stroke={eyeColor} strokeWidth="1.2" />
    </svg>
  );
}

/**
 * Mobile-hardened, voice-first AI Assistant — NO chat box!
 * Fixes Android Chrome / iOS Safari stalls:
 * - Explicit locale (`lang`) instead of empty string (prevents silent mobile stall)
 * - Unlocks speechSynthesis on the initial tap gesture
 * - Shows live interim transcript immediately in the top control bar
 * - Debounced final commit & safe non-blocking restart on `no-speech`
 */
export function TechBotAssistant() {
  const router = useRouter();
  const pathname = usePathname();
  const { setTheme, toast } = useApp();

  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [lang, setLang] = useState("en-US");
  const [expression, setExpression] = useState<RobotExpression>("idle");
  const [statusText, setStatusText] = useState("Listening…");
  const [spotIndex, setSpotIndex] = useState(0);
  const [history, setHistory] = useState<HistoryTurn[]>([]);

  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef(false);
  const pausedRef = useRef(false);
  const mutedRef = useRef(false);
  const busyRef = useRef(false);
  const langRef = useRef("en-US");
  const lastTranscriptRef = useRef("");
  const historyRef = useRef<HistoryTurn[]>([]);
  const pathnameRef = useRef(pathname);

  activeRef.current = active;
  pausedRef.current = paused;
  mutedRef.current = muted;
  langRef.current = lang;
  historyRef.current = history;
  pathnameRef.current = pathname;

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const stopAllAudioAndMic = useCallback(() => {
    clearRestartTimer();
    try {
      recRef.current?.abort?.();
    } catch {
      // ignore
    }
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
    recRef.current = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, [clearRestartTimer]);

  const walkToNextSpot = useCallback(() => {
    setSpotIndex((prev) => (prev + 1) % ROAM_SPOTS.length);
  }, []);

  const unlockMobileSpeech = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      const silent = new SpeechSynthesisUtterance(" ");
      silent.volume = 0;
      window.speechSynthesis.speak(silent);
    } catch {
      // ignore
    }
  }, []);

  const startListening = useCallback(() => {
    clearRestartTimer();
    if (!activeRef.current || pausedRef.current || busyRef.current) return;
    if (typeof window === "undefined") return;

    const SR =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance })
        .webkitSpeechRecognition;

    if (!SR) {
      setStatusText("Use Chrome/Edge for voice");
      setExpression("warning");
      toast({
        type: "warning",
        title: "Voice not supported in this browser",
        message: "Open TECH WATCH in Chrome (Android) or Safari (iOS).",
      });
      return;
    }

    try {
      recRef.current?.abort?.();
    } catch {
      // ignore
    }

    const rec = new SR();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = langRef.current || "en-US";
    lastTranscriptRef.current = "";

    let handled = false;
    const commitTranscript = (text: string) => {
      if (handled || !text.trim()) return;
      handled = true;
      lastTranscriptRef.current = "";
      processSpeechRef.current(text.trim());
    };

    rec.onresult = (ev) => {
      let interim = "";
      let finalStr = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const piece = res?.[0]?.transcript || "";
        if (res?.isFinal) finalStr += piece;
        else interim += piece;
      }

      const preview = (finalStr || interim).trim();
      if (preview) {
        lastTranscriptRef.current = preview;
        setStatusText(`“${preview.length > 44 ? preview.slice(0, 42) + "…" : preview}”`);
      }

      if (finalStr.trim()) {
        commitTranscript(finalStr);
      }
    };

    rec.onerror = (ev) => {
      const errCode = ev?.error || "";
      if (errCode === "not-allowed" || errCode === "service-not-allowed") {
        setPaused(true);
        pausedRef.current = true;
        setExpression("warning");
        setStatusText("Mic blocked — allow mic permission");
        return;
      }
      if (errCode === "no-speech") {
        setExpression("idle");
        setStatusText("No speech heard — tap Mic");
        return;
      }
      if (errCode === "network") {
        setExpression("warning");
        setStatusText("Voice network issue — tap Mic");
        return;
      }
      if (activeRef.current && !pausedRef.current && !busyRef.current) {
        setExpression("idle");
        setStatusText("Tap Mic to speak");
      }
    };

    rec.onend = () => {
      // Mobile Chrome sometimes ends without marking isFinal=true; commit captured text!
      if (!handled && lastTranscriptRef.current.trim() && activeRef.current && !pausedRef.current) {
        commitTranscript(lastTranscriptRef.current);
        return;
      }
      if (activeRef.current && !pausedRef.current && !busyRef.current) {
        setExpression("idle");
        setStatusText("Tap Mic to speak");
      }
    };

    recRef.current = rec;
    setExpression("listening");
    setStatusText(`Listening (${langRef.current.slice(0, 2).toUpperCase()})…`);
    try {
      rec.start();
    } catch {
      setExpression("idle");
      setStatusText("Tap Mic to speak");
    }
  }, [clearRestartTimer, toast]);

  const speakNatural = useCallback((text: string, onDone: () => void) => {
    if (mutedRef.current || typeof window === "undefined" || !("speechSynthesis" in window)) {
      setStatusText(text.length > 68 ? text.slice(0, 66) + "…" : text);
      setTimeout(onDone, 1200);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = langRef.current || "en-US";
      utter.rate = 1.02;
      utter.pitch = 1.02;

      let finished = false;
      const doneOnce = () => {
        if (finished) return;
        finished = true;
        onDone();
      };

      utter.onstart = () => {
        setExpression("talking");
        setStatusText(text.length > 68 ? text.slice(0, 66) + "…" : text);
      };
      utter.onend = doneOnce;
      utter.onerror = doneOnce;
      window.speechSynthesis.speak(utter);

      // Mobile safety timer: if browser swallows `onend`, release busy state so mic works again
      setTimeout(doneOnce, Math.min(18_000, Math.max(4_000, text.length * 85)));
    } catch {
      onDone();
    }
  }, []);

  const executeInAppAction = useCallback(
    (action?: { type?: string; target?: string }) => {
      if (!action || !action.type || action.type === "none") return;
      if (action.type === "navigate" && action.target && action.target.startsWith("/")) {
        walkToNextSpot();
        router.push(action.target);
      } else if (action.type === "search" && action.target) {
        walkToNextSpot();
        router.push(`/search?q=${encodeURIComponent(action.target)}`);
      } else if (action.type === "theme" && (action.target === "dark" || action.target === "light")) {
        setTheme(action.target);
      } else if (action.type === "scroll") {
        walkToNextSpot();
        if (action.target === "top") window.scrollTo({ top: 0, behavior: "smooth" });
        else if (action.target === "bottom")
          window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
        else if (action.target === "up") window.scrollBy({ top: -520, behavior: "smooth" });
        else window.scrollBy({ top: 520, behavior: "smooth" });
      }
    },
    [router, setTheme, walkToNextSpot]
  );

  const processSpeech = useCallback(
    async (transcript: string) => {
      if (busyRef.current) return;
      busyRef.current = true;
      clearRestartTimer();
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }

      setExpression("thinking");
      setStatusText(`Thinking: “${transcript.length > 34 ? transcript.slice(0, 32) + "…" : transcript}”`);

      try {
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: transcript,
            currentPath: pathnameRef.current,
            history: historyRef.current.slice(-6),
          }),
        });
        const data = (await res.json()) as {
          reply?: string;
          expression?: RobotExpression;
          action?: { type?: string; target?: string };
        };

        const reply = data.reply || "Got it!";
        setHistory((prev) => [
          ...prev.slice(-8),
          { role: "user", content: transcript },
          { role: "assistant", content: reply },
        ]);

        setExpression(data.expression || "happy");
        executeInAppAction(data.action);

        speakNatural(reply, () => {
          busyRef.current = false;
          if (activeRef.current && !pausedRef.current) {
            restartTimerRef.current = setTimeout(() => startListening(), 500);
          } else {
            setExpression("idle");
            setStatusText(pausedRef.current ? "Paused" : "Stopped");
          }
        });
      } catch {
        busyRef.current = false;
        setExpression("warning");
        setStatusText("Network error — tap Mic");
      }
    },
    [clearRestartTimer, executeInAppAction, speakNatural, startListening]
  );

  const processSpeechRef = useRef(processSpeech);
  processSpeechRef.current = processSpeech;

  const requestMicPermission = useCallback(async (): Promise<boolean> => {
    if (typeof window === "undefined") return false;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return true; // Fall through to SpeechRecognition
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      return true;
    } catch {
      setPaused(true);
      pausedRef.current = true;
      setExpression("warning");
      setStatusText("Tap lock icon → Mic → Allow");
      toast({
        type: "warning",
        title: "Microphone permission needed",
        message: "Tap the lock/tune icon in your browser address bar, set Microphone to Allow, then tap Mic.",
      });
      return false;
    }
  }, [toast]);

  const activateAssistant = async () => {
    unlockMobileSpeech();
    setActive(true);
    setPaused(false);
    activeRef.current = true;
    pausedRef.current = false;
    setExpression("happy");
    setStatusText("Allow mic to start…");
    const ok = await requestMicPermission();
    if (ok && activeRef.current && !pausedRef.current) {
      startListening();
    }
  };

  const togglePause = async () => {
    if (paused) {
      unlockMobileSpeech();
      const ok = await requestMicPermission();
      if (!ok) return;
      setPaused(false);
      pausedRef.current = false;
      startListening();
    } else {
      setPaused(true);
      pausedRef.current = true;
      busyRef.current = false;
      stopAllAudioAndMic();
      setExpression("idle");
      setStatusText("Paused");
    }
  };

  const manualMicTap = async () => {
    unlockMobileSpeech();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    const ok = await requestMicPermission();
    if (!ok) return;
    setPaused(false);
    pausedRef.current = false;
    busyRef.current = false;
    startListening();
  };

  const cycleLang = () => {
    const idx = LANG_OPTIONS.findIndex((o) => o.code === lang);
    const next = LANG_OPTIONS[(idx + 1) % LANG_OPTIONS.length];
    setLang(next.code);
    langRef.current = next.code;
    setStatusText(`Language: ${next.label}`);
    if (activeRef.current && !pausedRef.current && !busyRef.current) {
      restartTimerRef.current = setTimeout(() => startListening(), 250);
    }
  };

  const stopAssistant = () => {
    setActive(false);
    setPaused(false);
    activeRef.current = false;
    pausedRef.current = false;
    busyRef.current = false;
    stopAllAudioAndMic();
    setExpression("idle");
  };

  useEffect(() => {
    return () => stopAllAudioAndMic();
  }, [stopAllAudioAndMic]);

  const spot = ROAM_SPOTS[spotIndex];
  const currentLangLabel = LANG_OPTIONS.find((o) => o.code === lang)?.label || "EN";

  return (
    <>
      {/* Sleek Top Control Bar (NO chat box!) */}
      {active && (
        <div
          data-testid="techbot-topbar"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-2 px-3 py-2 rounded-full bg-[#0b1220]/95 backdrop-blur-xl border border-cyan-500/40 shadow-2xl shadow-cyan-950/60 max-w-[95vw]"
        >
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              paused
                ? "bg-amber-400"
                : expression === "listening"
                  ? "bg-emerald-400 animate-ping"
                  : expression === "talking"
                    ? "bg-cyan-400 animate-pulse"
                    : expression === "warning"
                      ? "bg-rose-400"
                      : "bg-blue-400 animate-pulse"
            }`}
          />
          <span
            data-testid="techbot-status"
            className="text-xs font-medium text-slate-100 truncate max-w-[40vw] sm:max-w-[300px]"
          >
            {statusText}
          </span>
          <div className="flex items-center gap-0.5 shrink-0 pl-1 border-l border-slate-700/80">
            <button
              onClick={manualMicTap}
              className="p-1.5 rounded-full hover:bg-white/10 text-emerald-400 transition cursor-pointer"
              title="Tap to speak"
              aria-label="Tap to speak"
            >
              <Mic className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={cycleLang}
              className="px-1.5 py-1 rounded-full hover:bg-white/10 text-[10px] font-mono font-bold text-cyan-300 transition cursor-pointer"
              title="Switch voice language"
              aria-label="Switch voice language"
            >
              {currentLangLabel}
            </button>
            <button
              onClick={togglePause}
              className="p-1.5 rounded-full hover:bg-white/10 text-slate-200 transition cursor-pointer"
              title={paused ? "Resume" : "Pause"}
              aria-label={paused ? "Resume" : "Pause"}
            >
              {paused ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
            </button>
            <button
              onClick={() => setMuted((m) => !m)}
              className="p-1.5 rounded-full hover:bg-white/10 text-slate-200 transition cursor-pointer"
              title={muted ? "Unmute" : "Mute"}
              aria-label={muted ? "Unmute" : "Mute"}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-slate-400" /> : <Volume2 className="w-3.5 h-3.5 text-cyan-400" />}
            </button>
            <button
              onClick={stopAssistant}
              className="p-1.5 rounded-full hover:bg-rose-500/20 text-rose-400 transition cursor-pointer"
              title="Stop assistant"
              aria-label="Stop assistant"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
            </button>
          </div>
        </div>
      )}

      {/* Floating Robot Icon (OFF) OR Free-Roaming Animated Mini Robot (ON) */}
      <button
        data-testid="techbot-robot"
        onClick={() => (active ? walkToNextSpot() : activateAssistant())}
        style={{ bottom: `${spot.bottom}px`, right: `${spot.right}px` }}
        className={`fixed z-50 rounded-full transition-all duration-700 ease-in-out cursor-pointer ${
          active
            ? "p-1 bg-transparent hover:scale-110"
            : "p-2 bg-[var(--bg-surface)] border border-blue-500/50 shadow-2xl shadow-blue-900/50 hover:scale-105"
        }`}
        aria-label={active ? "Move TechBot assistant" : "Start TechBot voice assistant"}
        title={active ? "TechBot active — tap to move" : "Tap to start TechBot voice assistant"}
      >
        <MiniRobotSvg expression={active ? expression : "idle"} size={active ? 68 : 44} />
      </button>
    </>
  );
}
