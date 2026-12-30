"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Pause, Play, Square, Volume2, VolumeX } from "lucide-react";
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

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

// Spots around the viewport the mini robot walks between when active
const ROAM_SPOTS = [
  { bottom: 24, right: 24 },
  { bottom: 24, right: 160 },
  { bottom: 96, right: 32 },
  { bottom: 24, right: 280 },
  { bottom: 110, right: 180 },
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
      {/* Antenna */}
      <line x1="32" y1="5" x2="32" y2="14" stroke={antennaColor} strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="5" r="4" fill={antennaColor}>
        {(expression === "listening" || expression === "talking") && (
          <animate attributeName="r" values="3;6;3" dur="0.9s" repeatCount="indefinite" />
        )}
      </circle>

      {/* Ears */}
      <rect x="6" y="25" width="6" height="14" rx="3" fill="#1e293b" stroke={eyeColor} strokeWidth="1.5" />
      <rect x="52" y="25" width="6" height="14" rx="3" fill="#1e293b" stroke={eyeColor} strokeWidth="1.5" />

      {/* Head */}
      <rect x="11" y="14" width="42" height="34" rx="12" fill="#0f172a" stroke={eyeColor} strokeWidth="2.5" />

      {/* Visor */}
      <rect x="16" y="21" width="32" height="18" rx="6" fill="#070b14" />

      {/* Expressive Eyes */}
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

      {/* Voice activity indicator bar (no lip sync) */}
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

      {/* Feet */}
      <rect x="19" y="51" width="10" height="5.5" rx="2.75" fill="#1e293b" stroke={eyeColor} strokeWidth="1.2" />
      <rect x="35" y="51" width="10" height="5.5" rx="2.75" fill="#1e293b" stroke={eyeColor} strokeWidth="1.2" />
    </svg>
  );
}

/**
 * Pure voice-first AI Assistant — NO chat box!
 * When activated: a sleek top control bar appears (status + Pause/Resume + Stop)
 * and the mini expressive robot appears freely on the screen, moving around and talking naturally.
 */
export function TechBotAssistant() {
  const router = useRouter();
  const pathname = usePathname();
  const { setTheme, toast } = useApp();

  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [expression, setExpression] = useState<RobotExpression>("idle");
  const [statusText, setStatusText] = useState("Listening…");
  const [spotIndex, setSpotIndex] = useState(0);
  const [history, setHistory] = useState<HistoryTurn[]>([]);

  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const activeRef = useRef(false);
  const pausedRef = useRef(false);
  const mutedRef = useRef(false);
  const busyRef = useRef(false);
  const historyRef = useRef<HistoryTurn[]>([]);
  const pathnameRef = useRef(pathname);

  activeRef.current = active;
  pausedRef.current = paused;
  mutedRef.current = muted;
  historyRef.current = history;
  pathnameRef.current = pathname;

  const stopAllAudioAndMic = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
    recRef.current = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const walkToNextSpot = useCallback(() => {
    setSpotIndex((prev) => (prev + 1) % ROAM_SPOTS.length);
  }, []);

  const startListening = useCallback(() => {
    if (!activeRef.current || pausedRef.current || busyRef.current) return;
    if (typeof window === "undefined") return;

    const SR =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance })
        .webkitSpeechRecognition;

    if (!SR) {
      setStatusText("Voice requires Chrome or Edge");
      setExpression("warning");
      toast({
        type: "warning",
        title: "Voice not supported in this browser",
        message: "Open TECH WATCH in Chrome or Edge for live voice conversation.",
      });
      return;
    }

    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }

    const rec = new SR();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = ""; // Mirrors user's browser/spoken language

    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript?.trim();
      if (transcript && activeRef.current && !pausedRef.current) {
        processSpeechRef.current(transcript);
      }
    };

    rec.onerror = () => {
      // Silently resume after short pause if still active and unpaused
      if (activeRef.current && !pausedRef.current && !busyRef.current) {
        setTimeout(() => startListening(), 900);
      }
    };

    rec.onend = () => {
      if (activeRef.current && !pausedRef.current && !busyRef.current) {
        setTimeout(() => startListening(), 350);
      }
    };

    recRef.current = rec;
    setExpression("listening");
    setStatusText("Listening…");
    try {
      rec.start();
    } catch {
      // Already running
    }
  }, [toast]);

  const speakNatural = useCallback(
    (text: string, onDone: () => void) => {
      if (mutedRef.current || typeof window === "undefined" || !("speechSynthesis" in window)) {
        onDone();
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 1.02;
        utter.pitch = 1.02;
        utter.onstart = () => {
          setExpression("talking");
          setStatusText(text.length > 78 ? text.slice(0, 76) + "…" : text);
        };
        utter.onend = () => onDone();
        utter.onerror = () => onDone();
        window.speechSynthesis.speak(utter);
      } catch {
        onDone();
      }
    },
    []
  );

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
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }

      setExpression("thinking");
      setStatusText(`“${transcript.length > 52 ? transcript.slice(0, 50) + "…" : transcript}”`);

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
            startListening();
          } else {
            setExpression("idle");
            setStatusText(pausedRef.current ? "Paused" : "Stopped");
          }
        });
      } catch {
        busyRef.current = false;
        setExpression("warning");
        setStatusText("Connection issue — listening again…");
        if (activeRef.current && !pausedRef.current) {
          setTimeout(() => startListening(), 1200);
        }
      }
    },
    [executeInAppAction, speakNatural, startListening]
  );

  const processSpeechRef = useRef(processSpeech);
  processSpeechRef.current = processSpeech;

  const activateAssistant = () => {
    setActive(true);
    setPaused(false);
    setExpression("happy");
    setStatusText("Hi! I'm listening…");
    activeRef.current = true;
    pausedRef.current = false;
    setTimeout(() => startListening(), 150);
  };

  const togglePause = () => {
    if (paused) {
      setPaused(false);
      pausedRef.current = false;
      setStatusText("Listening…");
      startListening();
    } else {
      setPaused(true);
      pausedRef.current = true;
      busyRef.current = false;
      stopAllAudioAndMic();
      setExpression("idle");
      setStatusText("Paused — tap Resume to talk");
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
    return () => {
      stopAllAudioAndMic();
    };
  }, [stopAllAudioAndMic]);

  const spot = ROAM_SPOTS[spotIndex];

  return (
    <>
      {/* Sleek Top Voice Control Bar (ONLY shown when assistant is active — NO chat box!) */}
      {active && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-3 px-4 py-2 rounded-full bg-[#0b1220]/95 backdrop-blur-xl border border-cyan-500/40 shadow-2xl shadow-cyan-950/60 max-w-[92vw]">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              paused
                ? "bg-amber-400"
                : expression === "listening"
                  ? "bg-emerald-400 animate-ping"
                  : expression === "talking"
                    ? "bg-cyan-400 animate-pulse"
                    : "bg-blue-400 animate-pulse"
            }`}
          />
          <span className="text-xs font-medium text-slate-100 truncate max-w-[46vw] sm:max-w-[340px]">
            {statusText}
          </span>
          <div className="flex items-center gap-1 shrink-0 pl-1 border-l border-slate-700/80">
            <button
              onClick={togglePause}
              className="p-1.5 rounded-full hover:bg-white/10 text-slate-200 transition cursor-pointer"
              title={paused ? "Resume listening" : "Pause listening"}
              aria-label={paused ? "Resume listening" : "Pause listening"}
            >
              {paused ? <Play className="w-3.5 h-3.5 text-emerald-400" /> : <Pause className="w-3.5 h-3.5 text-amber-400" />}
            </button>
            <button
              onClick={() => setMuted((m) => !m)}
              className="p-1.5 rounded-full hover:bg-white/10 text-slate-200 transition cursor-pointer"
              title={muted ? "Unmute robot voice" : "Mute robot voice"}
              aria-label={muted ? "Unmute robot voice" : "Mute robot voice"}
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
        onClick={() => (active ? walkToNextSpot() : activateAssistant())}
        style={{ bottom: `${spot.bottom}px`, right: `${spot.right}px` }}
        className={`fixed z-50 rounded-full transition-all duration-700 ease-in-out cursor-pointer ${
          active
            ? "p-1 bg-transparent hover:scale-110"
            : "p-2 bg-[var(--bg-surface)] border border-blue-500/50 shadow-2xl shadow-blue-900/50 hover:scale-105"
        }`}
        aria-label={active ? "Move TechBot assistant" : "Start TechBot voice assistant"}
        title={active ? "TechBot is active — click to move" : "Tap to start TechBot voice assistant"}
      >
        <MiniRobotSvg expression={active ? expression : "idle"} size={active ? 68 : 44} />
      </button>
    </>
  );
}
