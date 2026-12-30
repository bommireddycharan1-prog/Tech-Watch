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

function splitIntoSpeechChunks(text: string): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= 180) return [clean];

  const sentences = clean.match(/[^.!?]+[.!?]*/g) || [clean];
  const chunks: string[] = [];
  let current = "";
  for (const s of sentences) {
    const trimmed = s.trim();
    if (!trimmed) continue;
    if ((current + " " + trimmed).trim().length <= 190) {
      current = (current + " " + trimmed).trim();
    } else {
      if (current) chunks.push(current);
      current = trimmed;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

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
 * Endless Hands-Free Voice Assistant:
 * - Shows ONLY the user's spoken input as an auto-fading floating subtitle (dark/light aware).
 * - Speaks complete responses aloud in chunked utterances so long answers never cut off.
 * - True endless loop: automatically keeps listening forever until Pause or Stop is tapped.
 * - Full in-app control: navigate, search, scroll, theme, history, refresh, ingest, mark alerts read, click any visible button/link inside TECH WATCH.
 */
export function TechBotAssistant() {
  const router = useRouter();
  const pathname = usePathname();
  const { setTheme, toast } = useApp();

  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [expression, setExpression] = useState<RobotExpression>("idle");
  const [userCaption, setUserCaption] = useState<string | null>(null);
  const [spotIndex, setSpotIndex] = useState(0);
  const [history, setHistory] = useState<HistoryTurn[]>([]);

  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const captionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef(false);
  const pausedRef = useRef(false);
  const mutedRef = useRef(false);
  const busyRef = useRef(false);
  const speakingRef = useRef(false);
  const speechGenRef = useRef(0);
  const lastTranscriptRef = useRef("");
  const historyRef = useRef<HistoryTurn[]>([]);
  const pathnameRef = useRef(pathname);

  activeRef.current = active;
  pausedRef.current = paused;
  mutedRef.current = muted;
  historyRef.current = history;
  pathnameRef.current = pathname;

  const showUserCaption = useCallback((text: string, autoHideMs = 3800) => {
    if (captionTimerRef.current) clearTimeout(captionTimerRef.current);
    setUserCaption(text);
    if (autoHideMs > 0) {
      captionTimerRef.current = setTimeout(() => setUserCaption(null), autoHideMs);
    }
  }, []);

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const cancelSpeech = useCallback(() => {
    speechGenRef.current++;
    speakingRef.current = false;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const stopAllAudioAndMic = useCallback(() => {
    clearRestartTimer();
    cancelSpeech();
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
  }, [clearRestartTimer, cancelSpeech]);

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

  const scheduleRestart = useCallback(
    (delayMs = 450) => {
      clearRestartTimer();
      if (!activeRef.current || pausedRef.current) return;
      restartTimerRef.current = setTimeout(() => {
        if (activeRef.current && !pausedRef.current && !busyRef.current) {
          startListeningRef.current();
        }
      }, delayMs);
    },
    [clearRestartTimer]
  );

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
      setExpression("warning");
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
    rec.lang = navigator.language || "en-US";
    lastTranscriptRef.current = "";

    let handled = false;
    const commitTranscript = (text: string) => {
      if (handled || !text.trim()) return;
      handled = true;
      lastTranscriptRef.current = "";
      if (speakingRef.current) cancelSpeech();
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
        if (speakingRef.current && preview.length >= 2) {
          cancelSpeech();
          busyRef.current = false;
        }
        lastTranscriptRef.current = preview;
        showUserCaption(preview, 0);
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
        showUserCaption("Mic permission needed — allow Microphone in browser settings", 6000);
        return;
      }
      // Endless conversation: auto-restart on no-speech / aborted / network errors!
      if (activeRef.current && !pausedRef.current) {
        scheduleRestart(errCode === "network" ? 1500 : 350);
      }
    };

    rec.onend = () => {
      if (!handled && lastTranscriptRef.current.trim() && activeRef.current && !pausedRef.current) {
        commitTranscript(lastTranscriptRef.current);
        return;
      }
      // Endless conversation: never leave the mic dead unless user paused/stopped!
      if (activeRef.current && !pausedRef.current && !busyRef.current) {
        scheduleRestart(400);
      }
    };

    recRef.current = rec;
    setExpression(speakingRef.current ? "talking" : "listening");
    try {
      rec.start();
    } catch {
      scheduleRestart(700);
    }
  }, [cancelSpeech, clearRestartTimer, scheduleRestart, showUserCaption]);

  const startListeningRef = useRef(startListening);
  startListeningRef.current = startListening;

  const speakFullReply = useCallback(
    (text: string, onDone: () => void) => {
      if (mutedRef.current || typeof window === "undefined" || !("speechSynthesis" in window)) {
        speakingRef.current = false;
        onDone();
        return;
      }

      const chunks = splitIntoSpeechChunks(text);
      if (chunks.length === 0) {
        onDone();
        return;
      }

      const myGen = ++speechGenRef.current;
      window.speechSynthesis.cancel();
      speakingRef.current = true;
      setExpression("talking");

      let idx = 0;
      const speakNext = () => {
        if (myGen !== speechGenRef.current || !activeRef.current || pausedRef.current) {
          speakingRef.current = false;
          return;
        }
        if (idx >= chunks.length) {
          speakingRef.current = false;
          onDone();
          return;
        }

        const utter = new SpeechSynthesisUtterance(chunks[idx++]);
        utter.rate = 1.02;
        utter.pitch = 1.02;
        utter.onend = () => speakNext();
        utter.onerror = () => speakNext();
        window.speechSynthesis.speak(utter);

        // Allow barge-in listening right after starting first chunk
        if (idx === 1) {
          setTimeout(() => {
            if (myGen === speechGenRef.current && activeRef.current && !pausedRef.current && speakingRef.current) {
              busyRef.current = false;
              startListeningRef.current();
            }
          }, 450);
        }
      };

      speakNext();
    },
    []
  );

  const clickVisibleElementByText = useCallback((label: string) => {
    const needle = label.toLowerCase().trim();
    if (!needle) return;
    const candidates = Array.from(document.querySelectorAll("button, a"));
    const match = candidates.find((el) => {
      const txt = (el.textContent || "").toLowerCase().trim();
      const aria = (el.getAttribute("aria-label") || "").toLowerCase().trim();
      return (txt && txt.includes(needle)) || (aria && aria.includes(needle));
    }) as HTMLElement | undefined;

    if (match && !match.closest("[data-testid='techbot-topbar']")) {
      walkToNextSpot();
      match.click();
    }
  }, [walkToNextSpot]);

  const executeInAppAction = useCallback(
    async (action?: { type?: string; target?: string }) => {
      if (!action || !action.type || action.type === "none") return;

      switch (action.type) {
        case "navigate":
          if (action.target && action.target.startsWith("/")) {
            walkToNextSpot();
            router.push(action.target);
          }
          break;
        case "search":
          if (action.target) {
            walkToNextSpot();
            router.push(`/search?q=${encodeURIComponent(action.target)}`);
          }
          break;
        case "theme":
          if (action.target === "dark" || action.target === "light") setTheme(action.target);
          break;
        case "scroll":
          walkToNextSpot();
          if (action.target === "top") window.scrollTo({ top: 0, behavior: "smooth" });
          else if (action.target === "bottom")
            window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
          else if (action.target === "up") window.scrollBy({ top: -520, behavior: "smooth" });
          else window.scrollBy({ top: 520, behavior: "smooth" });
          break;
        case "history":
          walkToNextSpot();
          if (action.target === "forward") window.history.forward();
          else window.history.back();
          break;
        case "refresh":
          window.location.reload();
          break;
        case "ingest":
          walkToNextSpot();
          fetch("/api/ingest/run", { method: "POST" }).catch(() => {});
          break;
        case "mark_notifications_read":
          walkToNextSpot();
          fetch("/api/notifications/mark-read", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ all: true }),
          }).catch(() => {});
          break;
        case "click_text":
          if (action.target) clickVisibleElementByText(action.target);
          break;
      }
    },
    [clickVisibleElementByText, router, setTheme, walkToNextSpot]
  );

  const processSpeech = useCallback(
    async (transcript: string) => {
      if (busyRef.current) return;
      busyRef.current = true;
      clearRestartTimer();
      cancelSpeech();
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }

      setExpression("thinking");
      showUserCaption(transcript, 3600);

      try {
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: transcript,
            currentPath: pathnameRef.current,
            history: historyRef.current.slice(-10),
          }),
        });
        const data = (await res.json()) as {
          reply?: string;
          expression?: RobotExpression;
          action?: { type?: string; target?: string };
        };

        const reply = data.reply || "Done.";
        setHistory((prev) => [
          ...prev.slice(-10),
          { role: "user", content: transcript },
          { role: "assistant", content: reply },
        ]);

        setExpression(data.expression || "happy");
        executeInAppAction(data.action);

        speakFullReply(reply, () => {
          busyRef.current = false;
          if (activeRef.current && !pausedRef.current) {
            scheduleRestart(350);
          } else {
            setExpression("idle");
          }
        });
      } catch {
        busyRef.current = false;
        setExpression("warning");
        if (activeRef.current && !pausedRef.current) {
          scheduleRestart(1200);
        }
      }
    },
    [cancelSpeech, clearRestartTimer, executeInAppAction, scheduleRestart, showUserCaption, speakFullReply]
  );

  const processSpeechRef = useRef(processSpeech);
  processSpeechRef.current = processSpeech;

  const requestMicPermission = useCallback(async (): Promise<boolean> => {
    if (typeof window === "undefined") return false;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      return true;
    } catch {
      setPaused(true);
      pausedRef.current = true;
      setExpression("warning");
      showUserCaption("Tap lock icon → Microphone → Allow", 6000);
      toast({
        type: "warning",
        title: "Microphone permission needed",
        message: "Set Microphone to Allow in your browser settings, then tap Mic.",
      });
      return false;
    }
  }, [showUserCaption, toast]);

  const activateAssistant = async () => {
    unlockMobileSpeech();
    setActive(true);
    setPaused(false);
    activeRef.current = true;
    pausedRef.current = false;
    setExpression("happy");
    const ok = await requestMicPermission();
    if (ok && activeRef.current && !pausedRef.current) {
      startListening();
    }
  };

  const interruptAndListen = async () => {
    unlockMobileSpeech();
    cancelSpeech();
    busyRef.current = false;
    const ok = await requestMicPermission();
    if (!ok) return;
    setPaused(false);
    pausedRef.current = false;
    startListening();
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
      setUserCaption(null);
    }
  };

  const stopAssistant = () => {
    setActive(false);
    setPaused(false);
    activeRef.current = false;
    pausedRef.current = false;
    busyRef.current = false;
    setUserCaption(null);
    stopAllAudioAndMic();
    setExpression("idle");
  };

  useEffect(() => {
    return () => {
      if (captionTimerRef.current) clearTimeout(captionTimerRef.current);
      stopAllAudioAndMic();
    };
  }, [stopAllAudioAndMic]);

  const spot = ROAM_SPOTS[spotIndex];

  return (
    <>
      {/* Minimal Clean Top Bar — ONLY status dot + controls */}
      {active && (
        <div
          data-testid="techbot-topbar"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--bg-surface)]/95 backdrop-blur-xl border border-cyan-500/40 shadow-2xl"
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
          <button
            onClick={interruptAndListen}
            className="p-1.5 rounded-full hover:bg-[var(--bg-surface-hover)] text-emerald-500 transition cursor-pointer"
            title="Speak / Interrupt"
            aria-label="Speak or interrupt"
          >
            <Mic className="w-4 h-4" />
          </button>
          <button
            onClick={togglePause}
            className="p-1.5 rounded-full hover:bg-[var(--bg-surface-hover)] tw-text-primary transition cursor-pointer"
            title={paused ? "Resume" : "Pause"}
            aria-label={paused ? "Resume" : "Pause"}
          >
            {paused ? <Play className="w-4 h-4 text-emerald-500" /> : <Pause className="w-4 h-4 text-amber-500" />}
          </button>
          <button
            onClick={() => {
              const next = !muted;
              setMuted(next);
              if (next) cancelSpeech();
            }}
            className="p-1.5 rounded-full hover:bg-[var(--bg-surface-hover)] tw-text-primary transition cursor-pointer"
            title={muted ? "Unmute" : "Mute"}
            aria-label={muted ? "Unmute" : "Mute"}
          >
            {muted ? <VolumeX className="w-4 h-4 tw-text-muted" /> : <Volume2 className="w-4 h-4 text-cyan-500" />}
          </button>
          <button
            onClick={stopAssistant}
            className="p-1.5 rounded-full hover:bg-rose-500/15 text-rose-500 transition cursor-pointer"
            title="Stop assistant"
            aria-label="Stop assistant"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
          </button>
        </div>
      )}

      {/* Auto-fading on-screen subtitle showing ONLY what YOU spoke (Dark & Light mode aware!) */}
      {active && userCaption && (
        <div
          data-testid="techbot-subtitle"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[55] max-w-[88vw] sm:max-w-lg px-5 py-2.5 rounded-2xl tw-surface border border-[var(--border-strong)] shadow-2xl text-center pointer-events-none transition-opacity duration-500"
        >
          <p className="text-sm sm:text-base font-medium tw-text-primary leading-snug">
            “{userCaption}”
          </p>
        </div>
      )}

      {/* Floating Robot Icon (OFF) OR Free-Roaming Animated Mini Robot (ON — tap to interrupt!) */}
      <button
        data-testid="techbot-robot"
        onClick={() => (active ? interruptAndListen() : activateAssistant())}
        style={{ bottom: `${spot.bottom}px`, right: `${spot.right}px` }}
        className={`fixed z-50 rounded-full transition-all duration-700 ease-in-out cursor-pointer ${
          active
            ? "p-1 bg-transparent hover:scale-110"
            : "p-2 bg-[var(--bg-surface)] border border-blue-500/50 shadow-2xl shadow-blue-900/50 hover:scale-105"
        }`}
        aria-label={active ? "Interrupt and speak to TechBot" : "Start TechBot voice assistant"}
        title={active ? "Tap to interrupt & speak" : "Tap to start TechBot voice assistant"}
      >
        <MiniRobotSvg expression={active ? expression : "idle"} size={active ? 68 : 44} />
      </button>
    </>
  );
}
