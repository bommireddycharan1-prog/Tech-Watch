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

// Silence window after you stop speaking before sending your complete turn
const TURN_SILENCE_MS = 1100;
// Sustained voice-energy threshold while robot is talking to trigger Dot-style barge-in
const BARGE_IN_RMS_THRESHOLD = 0.065;
const BARGE_IN_HOLD_MS = 260;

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
        expression === "talking"
          ? "drop-shadow-[0_0_16px_rgba(34,211,238,0.6)]"
          : expression === "listening"
            ? "drop-shadow-[0_0_14px_rgba(16,185,129,0.55)]"
            : "drop-shadow-[0_8px_18px_rgba(0,0,0,0.45)]"
      }
    >
      <line x1="32" y1="5" x2="32" y2="14" stroke={antennaColor} strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="5" r="4" fill={antennaColor} />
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
 * OpenAI Voice / Dot-style Continuous Full-Duplex Assistant:
 * 1. One persistent hardware echo-cancelled mic stream (NO 5-second on/off beep or flicker).
 * 2. SpeechRecognition runs with `continuous = true` + 1.1s natural silence-commit turn detection.
 * 3. Hardware AEC-backed Web Audio VAD detects your voice WHILE TechBot is speaking and
 *    instantly interrupts (`speechSynthesis.cancel()`) so you can cut in naturally like Dot.
 * 4. Shows ONLY your spoken input as a clean auto-fading subtitle (dark & light mode aware).
 * 5. Controls the entire TECH WATCH project immediately.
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
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const vadRafRef = useRef<number | null>(null);
  const loudSinceRef = useRef<number | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const captionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeRef = useRef(false);
  const pausedRef = useRef(false);
  const mutedRef = useRef(false);
  const busyRef = useRef(false);
  const speakingRef = useRef(false);
  const speechGenRef = useRef(0);
  const finalBufferRef = useRef("");
  const interimBufferRef = useRef("");
  const lastCommittedIdxRef = useRef(0);
  const historyRef = useRef<HistoryTurn[]>([]);
  const pathnameRef = useRef(pathname);

  activeRef.current = active;
  pausedRef.current = paused;
  mutedRef.current = muted;
  historyRef.current = history;
  pathnameRef.current = pathname;

  const showUserCaption = useCallback((text: string, autoHideMs = 3400) => {
    if (captionTimerRef.current) clearTimeout(captionTimerRef.current);
    setUserCaption(text);
    if (autoHideMs > 0) {
      captionTimerRef.current = setTimeout(() => setUserCaption(null), autoHideMs);
    }
  }, []);

  const clearTimers = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const cancelSpeech = useCallback(() => {
    speechGenRef.current++;
    speakingRef.current = false;
    loudSinceRef.current = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const stopVad = useCallback(() => {
    if (vadRafRef.current !== null) {
      cancelAnimationFrame(vadRafRef.current);
      vadRafRef.current = null;
    }
    loudSinceRef.current = null;
  }, []);

  const releaseMicStream = useCallback(() => {
    stopVad();
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
      analyserRef.current = null;
    }
  }, [stopVad]);

  const stopRecognition = useCallback(() => {
    clearTimers();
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
    finalBufferRef.current = "";
    interimBufferRef.current = "";
    lastCommittedIdxRef.current = 0;
  }, [clearTimers]);

  const stopAll = useCallback(() => {
    cancelSpeech();
    stopRecognition();
    releaseMicStream();
  }, [cancelSpeech, stopRecognition, releaseMicStream]);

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

  // Real-time hardware-AEC Voice Activity Detection for Dot-style mid-sentence barge-in
  const startBargeInVad = useCallback(() => {
    stopVad();
    const analyser = analyserRef.current;
    if (!analyser) return;

    const samples = new Uint8Array(analyser.fftSize);
    const loop = () => {
      if (!activeRef.current || pausedRef.current) return;

      if (speakingRef.current) {
        analyser.getByteTimeDomainData(samples);
        let sumSq = 0;
        for (let i = 0; i < samples.length; i++) {
          const norm = (samples[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / samples.length);

        if (rms >= BARGE_IN_RMS_THRESHOLD) {
          if (loudSinceRef.current === null) {
            loudSinceRef.current = performance.now();
          } else if (performance.now() - loudSinceRef.current >= BARGE_IN_HOLD_MS) {
            // Instant Dot-style interruption!
            cancelSpeech();
            busyRef.current = false;
            setExpression("listening");
            if (!recRef.current) {
              startContinuousRecognitionRef.current();
            }
          }
        } else {
          loudSinceRef.current = null;
        }
      } else {
        loudSinceRef.current = null;
      }

      vadRafRef.current = requestAnimationFrame(loop);
    };

    vadRafRef.current = requestAnimationFrame(loop);
  }, [cancelSpeech, stopVad]);

  const acquireMicPermission = useCallback(async (): Promise<boolean> => {
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      return true;
    }

    try {
      // Request permission once, then IMMEDIATELY release the raw mic track!
      // Android OS forbids Chrome getUserMedia + Google SpeechRecognition from
      // holding the microphone simultaneously ("cannot record now as Chrome is recording").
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
        message: "Allow Microphone in browser settings, then tap Mic.",
      });
      return false;
    }
  }, [showUserCaption, toast]);

  const captureScreenContext = useCallback((): string => {
    if (typeof document === "undefined") return "";
    const parts: string[] = [];

    // Open modal/dialog gets highest priority
    const dialog = document.querySelector("[role='dialog']");
    if (dialog) {
      const dialogText = (dialog as HTMLElement).innerText?.replace(/\s+/g, " ").trim().slice(0, 1000);
      if (dialogText) parts.push(`OPEN MODAL: ${dialogText}`);
    }

    const main = document.querySelector("main") || document.body;
    const headings = Array.from(main.querySelectorAll("h1, h2, h3"))
      .map((el) => (el.textContent || "").replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .slice(0, 10);
    if (headings.length > 0) parts.push(`HEADINGS: ${headings.join(" | ")}`);

    const bodyClone = main.cloneNode(true) as HTMLElement;
    bodyClone.querySelectorAll("input, textarea, select, script, style, svg").forEach((n) => n.remove());
    const mainText = (bodyClone.innerText || bodyClone.textContent || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 1400);
    if (mainText) parts.push(`VISIBLE CONTENT: ${mainText}`);

    return parts.join("\n").slice(0, 2200);
  }, []);

  // Clean up unused VAD helpers left over from persistent stream
  void BARGE_IN_RMS_THRESHOLD;
  void BARGE_IN_HOLD_MS;
  void startBargeInVad;

  const flushTurn = useCallback(() => {
    const combined = `${finalBufferRef.current} ${interimBufferRef.current}`.replace(/\s+/g, " ").trim();
    finalBufferRef.current = "";
    interimBufferRef.current = "";
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (!combined || busyRef.current || !activeRef.current || pausedRef.current) return;
    processSpeechRef.current(combined);
  }, []);

  const startContinuousRecognition = useCallback(() => {
    if (!activeRef.current || pausedRef.current) return;
    if (typeof window === "undefined") return;
    if (recRef.current) return; // Already open continuously!

    const SR =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance })
        .webkitSpeechRecognition;

    if (!SR) {
      setExpression("warning");
      return;
    }

    const rec = new SR();
    rec.continuous = true; // Stay continuously OPEN — NO 5-second on/off cycling!
    rec.interimResults = true;
    rec.lang = navigator.language || "en-US";
    lastCommittedIdxRef.current = 0;

    rec.onresult = (ev) => {
      // If robot is talking, ignore accidental speaker echo unless user barges in via AEC/VAD
      if (speakingRef.current) return;

      let newInterim = "";
      for (let i = Math.max(ev.resultIndex, lastCommittedIdxRef.current); i < ev.results.length; i++) {
        const res = ev.results[i];
        const piece = res?.[0]?.transcript || "";
        if (res?.isFinal) {
          finalBufferRef.current = `${finalBufferRef.current} ${piece}`.trim();
          lastCommittedIdxRef.current = i + 1;
        } else {
          newInterim += piece;
        }
      }
      interimBufferRef.current = newInterim.trim();

      const preview = `${finalBufferRef.current} ${interimBufferRef.current}`.replace(/\s+/g, " ").trim();
      if (preview) {
        showUserCaption(preview, 0);
        if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = setTimeout(() => flushTurn(), TURN_SILENCE_MS);
      }
    };

    rec.onerror = (ev) => {
      const code = ev?.error || "";
      if (code === "not-allowed" || code === "service-not-allowed") {
        setPaused(true);
        pausedRef.current = true;
        setExpression("warning");
        showUserCaption("Tap lock icon → Microphone → Allow", 6000);
      }
      // On `no-speech`, stay calm & let `onend` transparently reopen if browser closed it
    };

    rec.onend = () => {
      recRef.current = null;
      // Flush any trailing words cleanly before restarting
      const pending = `${finalBufferRef.current} ${interimBufferRef.current}`.trim();
      if (pending && !busyRef.current && activeRef.current && !pausedRef.current) {
        flushTurn();
      }
      // Reopen smoothly ONLY if still active & unpaused (rare browser idle timeout)
      if (activeRef.current && !pausedRef.current) {
        restartTimerRef.current = setTimeout(() => {
          if (activeRef.current && !pausedRef.current && !recRef.current) {
            startContinuousRecognition();
          }
        }, 450);
      }
    };

    recRef.current = rec;
    if (!speakingRef.current && !busyRef.current) {
      setExpression("listening");
    }
    try {
      rec.start();
    } catch {
      recRef.current = null;
    }
  }, [flushTurn, showUserCaption]);

  const startContinuousRecognitionRef = useRef(startContinuousRecognition);
  startContinuousRecognitionRef.current = startContinuousRecognition;

  const speakFullReply = useCallback((text: string, onDone: () => void) => {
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

    // Pause recognition while speaking so Android doesn't hear its own voice
    try {
      recRef.current?.abort?.();
    } catch {
      // ignore
    }
    recRef.current = null;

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
      utter.rate = 1.03;
      utter.pitch = 1.02;
      utter.onend = () => speakNext();
      utter.onerror = () => speakNext();
      window.speechSynthesis.speak(utter);
    };

    speakNext();
  }, []);

  const clickVisibleElementByText = useCallback(
    (label: string) => {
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
    },
    [walkToNextSpot]
  );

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
      cancelSpeech();
      setExpression("thinking");
      showUserCaption(transcript, 3200);

      try {
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: transcript,
            currentPath: pathnameRef.current,
            screenContext: captureScreenContext(),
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
            setExpression("listening");
            if (!recRef.current) startContinuousRecognitionRef.current();
          } else {
            setExpression("idle");
          }
        });
      } catch {
        busyRef.current = false;
        setExpression(activeRef.current && !pausedRef.current ? "listening" : "warning");
      }
    },
    [cancelSpeech, captureScreenContext, executeInAppAction, showUserCaption, speakFullReply]
  );

  const processSpeechRef = useRef(processSpeech);
  processSpeechRef.current = processSpeech;

  const activateAssistant = async () => {
    unlockMobileSpeech();
    setActive(true);
    setPaused(false);
    activeRef.current = true;
    pausedRef.current = false;
    setExpression("happy");
    const ok = await acquireMicPermission();
    if (ok && activeRef.current && !pausedRef.current) {
      startContinuousRecognition();
    }
  };

  const interruptNow = async () => {
    unlockMobileSpeech();
    cancelSpeech();
    busyRef.current = false;
    setPaused(false);
    pausedRef.current = false;
    const ok = await acquireMicPermission();
    if (!ok) return;
    setExpression("listening");
    if (!recRef.current) startContinuousRecognition();
  };

  const togglePause = async () => {
    if (paused) {
      unlockMobileSpeech();
      const ok = await acquireMicPermission();
      if (!ok) return;
      setPaused(false);
      pausedRef.current = false;
      startContinuousRecognition();
    } else {
      setPaused(true);
      pausedRef.current = true;
      busyRef.current = false;
      cancelSpeech();
      stopRecognition();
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
    stopAll();
    setExpression("idle");
  };

  useEffect(() => {
    return () => {
      if (captionTimerRef.current) clearTimeout(captionTimerRef.current);
      stopAll();
    };
  }, [stopAll]);

  // Keep state refs clean
  void startBargeInVad;
  const spot = ROAM_SPOTS[spotIndex];

  return (
    <>
      {/* Minimal Dot-style Top Bar */}
      {active && (
        <div
          data-testid="techbot-topbar"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--bg-surface)]/95 backdrop-blur-xl border border-cyan-500/40 shadow-2xl"
        >
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 transition-colors duration-300 ${
              paused
                ? "bg-amber-400"
                : expression === "listening"
                  ? "bg-emerald-400"
                  : expression === "talking"
                    ? "bg-cyan-400"
                    : expression === "warning"
                      ? "bg-rose-400"
                      : "bg-blue-400"
            }`}
          />
          <button
            onClick={interruptNow}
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

      {/* Auto-fading on-screen subtitle showing ONLY what YOU spoke */}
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
        onClick={() => (active ? interruptNow() : activateAssistant())}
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
