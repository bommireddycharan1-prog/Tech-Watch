"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Mic, Pause, Play, Square, Volume2, VolumeX } from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";
import { detectAgentGoal, detectInstantCommandWithReply } from "@/lib/assistant/commands";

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

// Patient silence window after you finish speaking before sending your complete turn.
// 2.1s prevents cutting you off mid-sentence when you pause briefly to breathe or think.
const TURN_SILENCE_MS = 2100;
// Calibrated barge-in threshold: catches intentional speech while ignoring room noise
// and laptop speaker bleed from TechBot's own TTS voice.
const BARGE_IN_RMS_THRESHOLD = 0.085;
const BARGE_IN_HOLD_MS = 280;
// Grace period right after TTS starts so the first spoken syllable never self-interrupts
const TTS_BARGE_IN_GRACE_MS = 650;
// Ignore repeated identical transcripts inside this window (prevents TV/room audio loops)
const DEDUP_WINDOW_MS = 4500;

const TELUGU_SCRIPT_RE = /[\u0C00-\u0C7F]/;

function isMobileDevice(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  if (/android|iphone|ipad|ipod|mobile|tablet/i.test(navigator.userAgent)) return true;
  if (typeof navigator.maxTouchPoints === "number" && navigator.maxTouchPoints > 1) return true;
  if (typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches) return true;
  return false;
}

function splitIntoSpeechChunks(text: string): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= 180) return [clean];

  const sentences = clean.match(/[^.!?।\n]+[.!?।]*/g) || [clean];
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

interface LiveConfig {
  enabled: boolean;
  provider?: string;
  model?: string;
  label?: string;
  apiKey?: string;
  wsUrl?: string;
}

/**
 * Picks ONE consistent voice for each language so replies never jump randomly
 * between male and female voices across turns or sentence chunks.
 */
function pickConsistentVoice(targetLang: string): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const isTe = targetLang.toLowerCase().startsWith("te");
  if (isTe) {
    return (
      voices.find((v) => v.lang.toLowerCase().startsWith("te") && /female|google/i.test(v.name)) ||
      voices.find((v) => v.lang.toLowerCase().startsWith("te")) ||
      null
    );
  }

  // Lock to a consistent natural female English voice whenever available
  return (
    voices.find((v) => /google uk english female/i.test(v.name)) ||
    voices.find((v) => /google.*english.*female|samantha|zira|aria|jenny|neerja|heera/i.test(v.name)) ||
    voices.find((v) => v.lang.toLowerCase() === "en-in") ||
    voices.find((v) => v.lang.toLowerCase() === "en-us") ||
    voices.find((v) => v.lang.toLowerCase().startsWith("en")) ||
    null
  );
}

function base64Pcm16ToFloat32(b64: string): Float32Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    out[i] = view.getInt16(i * 2, true) / 32768;
  }
  return out;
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
 * Dot-style Voice Assistant:
 * - Zero text/output bubbles displayed on screen (pure voice experience).
 * - Desktop: hardware echo-cancelled Web Audio VAD runs WHILE TechBot speaks so
 *   talking mid-sentence instantly cancels TTS, aborts any in-flight request,
 *   acknowledges naturally ("I'm listening"), and listens to your new turn.
 * - Android: releases raw MediaStream immediately so Google SpeechRecognition works
 *   without the "cannot record now as Chrome is recording" OS lock.
 * - One-tap EN / తె toggle for native Telugu (or English) speech recognition + auto
 *   script detection for natural Telugu TTS replies.
 */
export function TechBotAssistant() {
  const router = useRouter();
  const pathname = usePathname();
  const { setTheme, toast } = useApp();

  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [sttLang, setSttLang] = useState<"en-IN" | "te-IN">("en-IN");
  const [expression, setExpression] = useState<RobotExpression>("idle");
  const [activeAiLabel, setActiveAiLabel] = useState<string>("");
  const [spotIndex, setSpotIndex] = useState(0);
  const [history, setHistory] = useState<HistoryTurn[]>([]);

  const recRef = useRef<SpeechRecognitionInstance | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const vadRafRef = useRef<number | null>(null);
  const loudSinceRef = useRef<number | null>(null);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortCtrlRef = useRef<AbortController | null>(null);
  const liveWsRef = useRef<WebSocket | null>(null);
  const liveReadyRef = useRef(false);
  const liveModelRef = useRef<string | null>(null);
  const liveAudioCtxRef = useRef<AudioContext | null>(null);
  const livePlayHeadRef = useRef(0);
  const liveSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const liveTurnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const liveTurnAbortedRef = useRef(false);
  const bargeInCooldownUntilRef = useRef(0);
  const liveFallbackNotifiedRef = useRef(false);
  const recStartedAtRef = useRef(0);
  const quickEndCountRef = useRef(0);

  const activeRef = useRef(false);
  const pausedRef = useRef(false);
  const mutedRef = useRef(false);
  const sttLangRef = useRef<"en-IN" | "te-IN">("en-IN");
  const busyRef = useRef(false);
  const speakingRef = useRef(false);
  const speechGenRef = useRef(0);
  const finalBufferRef = useRef("");
  const interimBufferRef = useRef("");
  const lastCommittedIdxRef = useRef(0);
  const lastTranscriptRef = useRef<{ text: string; at: number }>({ text: "", at: 0 });
  const historyRef = useRef<HistoryTurn[]>([]);
  const pathnameRef = useRef(pathname);

  activeRef.current = active;
  pausedRef.current = paused;
  mutedRef.current = muted;
  sttLangRef.current = sttLang;
  historyRef.current = history;
  pathnameRef.current = pathname;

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

  const abortInFlight = useCallback(() => {
    if (abortCtrlRef.current) {
      abortCtrlRef.current.abort();
      abortCtrlRef.current = null;
    }
  }, []);

  const stopLiveAudio = useCallback(() => {
    liveTurnAbortedRef.current = true;
    if (liveTurnTimerRef.current) {
      clearTimeout(liveTurnTimerRef.current);
      liveTurnTimerRef.current = null;
    }
    for (const src of liveSourcesRef.current) {
      try {
        src.stop(0);
        src.disconnect();
      } catch {
        // ignore
      }
    }
    liveSourcesRef.current = [];
    livePlayHeadRef.current = 0;
    if (liveAudioCtxRef.current && liveAudioCtxRef.current.state === "running") {
      liveAudioCtxRef.current.suspend().catch(() => {});
    }
  }, []);

  const closeLiveWs = useCallback(() => {
    stopLiveAudio();
    liveReadyRef.current = false;
    liveModelRef.current = null;
    if (liveWsRef.current) {
      try {
        liveWsRef.current.close(1000, "stopped");
      } catch {
        // ignore
      }
      liveWsRef.current = null;
    }
    if (liveAudioCtxRef.current) {
      liveAudioCtxRef.current.close().catch(() => {});
      liveAudioCtxRef.current = null;
    }
  }, [stopLiveAudio]);

  const cancelSpeech = useCallback(() => {
    speechGenRef.current++;
    speakingRef.current = false;
    loudSinceRef.current = null;
    stopLiveAudio();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      // Do NOT call speechSynthesis.pause() before cancel() — Chrome/Android can
      // stay permanently stuck in a paused state and silence all future replies.
      window.speechSynthesis.cancel();
    }
  }, [stopLiveAudio]);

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
    abortInFlight();
    cancelSpeech();
    closeLiveWs();
    stopRecognition();
    releaseMicStream();
  }, [abortInFlight, cancelSpeech, closeLiveWs, stopRecognition, releaseMicStream]);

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

  // Sequential mobile-safe barge-in: open echo-cancelled VAD ONLY while TTS is playing
  // (when SpeechRecognition is stopped), and release the raw track before reopening SpeechRecognition.
  const startMobileSpeakingVad = useCallback(async () => {
    if (!isMobileDevice()) return;
    if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) return;
    if (streamRef.current || !speakingRef.current || !activeRef.current || pausedRef.current) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (!speakingRef.current || !activeRef.current || pausedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        return;
      }

      const ctx = new AudioCtx();
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      audioCtxRef.current = ctx;
      analyserRef.current = analyser;

      const samples = new Uint8Array(analyser.fftSize);
      const loop = () => {
        if (!activeRef.current || pausedRef.current || !speakingRef.current) {
          releaseMicStream();
          return;
        }
        if (Date.now() >= bargeInCooldownUntilRef.current) {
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
              bargeInCooldownUntilRef.current = Date.now() + 900;
              abortInFlight();
              cancelSpeech();
              releaseMicStream();
              busyRef.current = false;
              setExpression("listening");
              // Brief AudioFlinger settle delay on Android before opening SpeechRecognition
              setTimeout(() => {
                if (activeRef.current && !pausedRef.current && !recRef.current && !speakingRef.current) {
                  startContinuousRecognitionRef.current();
                }
              }, 260);
              return;
            }
          } else {
            loudSinceRef.current = null;
          }
        }
        vadRafRef.current = requestAnimationFrame(loop);
      };
      vadRafRef.current = requestAnimationFrame(loop);
    } catch {
      // Silently ignore if mobile browser denies concurrent VAD during TTS
    }
  }, [abortInFlight, cancelSpeech, releaseMicStream]);

  // Dot-style barge-in: real-time hardware-AEC Voice Activity Detection while TechBot speaks (desktop)
  const startBargeInVad = useCallback(() => {
    if (isMobileDevice()) return;
    stopVad();
    const analyser = analyserRef.current;
    if (!analyser) return;

    const samples = new Uint8Array(analyser.fftSize);
    const loop = () => {
      if (!activeRef.current || pausedRef.current) return;

      if (speakingRef.current && Date.now() >= bargeInCooldownUntilRef.current) {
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
            // Instant Dot-style interruption: stop all audio immediately and
            // start SpeechRecognition right away so your first words are NOT dropped.
            bargeInCooldownUntilRef.current = Date.now() + 900;
            abortInFlight();
            cancelSpeech();
            busyRef.current = false;
            setExpression("listening");
            if (activeRef.current && !pausedRef.current && !recRef.current) {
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
  }, [abortInFlight, cancelSpeech, stopVad]);

  const acquireMicAccess = useCallback(async (): Promise<boolean> => {
    if (typeof window === "undefined") {
      return true;
    }

    // CRITICAL FIX FOR ANDROID/MOBILE:
    // Calling getUserMedia() even briefly on Android locks AudioFlinger and causes
    // "Speech Recognition and Synthesis from Google cannot record now as Chrome is recording".
    // On mobile/touch devices, let SpeechRecognition handle OS mic permission natively!
    if (isMobileDevice()) {
      releaseMicStream();
      return true;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      return true;
    }

    // Desktop: keep a single hardware echo-cancelled stream alive for true voice barge-in
    if (streamRef.current && streamRef.current.active) {
      if (audioCtxRef.current && audioCtxRef.current.state === "suspended") {
        audioCtxRef.current.resume().catch(() => {});
      }
      startBargeInVad();
      return true;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        audioCtxRef.current = ctx;
        analyserRef.current = analyser;
        startBargeInVad();
      }
      return true;
    } catch {
      setPaused(true);
      pausedRef.current = true;
      setExpression("warning");
      toast({
        type: "warning",
        title: "Microphone permission needed",
        message: "Allow Microphone in browser settings, then tap Mic.",
      });
      return false;
    }
  }, [releaseMicStream, startBargeInVad, toast]);

  const captureScreenContext = useCallback((): string => {
    if (typeof document === "undefined") return "";
    const parts: string[] = [];

    const dialog = document.querySelector("[role='dialog']");
    if (dialog) {
      const dialogText = (dialog as HTMLElement).innerText?.replace(/\s+/g, " ").trim().slice(0, 4000);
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

    return parts.join("\n").slice(0, 4600);
  }, []);

  const flushTurn = useCallback(() => {
    const combined = `${finalBufferRef.current} ${interimBufferRef.current}`.replace(/\s+/g, " ").trim();
    finalBufferRef.current = "";
    interimBufferRef.current = "";
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (!combined || combined.length < 2 || busyRef.current || !activeRef.current || pausedRef.current) {
      return;
    }

    // Prevent background/TV echo loops of the exact same sentence
    const now = Date.now();
    if (
      combined.toLowerCase() === lastTranscriptRef.current.text.toLowerCase() &&
      now - lastTranscriptRef.current.at < DEDUP_WINDOW_MS
    ) {
      return;
    }
    lastTranscriptRef.current = { text: combined, at: now };

    processSpeechRef.current(combined);
  }, []);

  const startContinuousRecognition = useCallback(() => {
    if (!activeRef.current || pausedRef.current) return;
    if (typeof window === "undefined") return;
    if (recRef.current) return;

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
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = sttLangRef.current;
    lastCommittedIdxRef.current = 0;

    rec.onresult = (ev) => {
      // Never transcribe TechBot's own TTS speaker output; desktop barge-in is handled by AEC VAD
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
        toast({
          type: "warning",
          title: "Microphone blocked",
          message: "Allow Microphone permission in your browser.",
        });
      }
    };

    rec.onend = () => {
      recRef.current = null;
      const livedMs = Date.now() - recStartedAtRef.current;
      const pending = `${finalBufferRef.current} ${interimBufferRef.current}`.trim();
      if (pending && !busyRef.current && !speakingRef.current && activeRef.current && !pausedRef.current) {
        flushTurn();
      }
      if (activeRef.current && !pausedRef.current && !speakingRef.current && !busyRef.current) {
        // Back off smoothly on mobile / rapid exits to stop blinking & OS chime flicker
        if (livedMs < 1400) {
          quickEndCountRef.current = Math.min(quickEndCountRef.current + 1, 5);
        } else {
          quickEndCountRef.current = 0;
        }
        const mobile = isMobileDevice();
        const delayMs = mobile
          ? Math.min(3500, 1100 + quickEndCountRef.current * 450)
          : Math.min(1800, 420 + quickEndCountRef.current * 250);

        if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
        restartTimerRef.current = setTimeout(() => {
          if (activeRef.current && !pausedRef.current && !speakingRef.current && !busyRef.current && !recRef.current) {
            startContinuousRecognition();
          }
        }, delayMs);
      }
    };

    recRef.current = rec;
    recStartedAtRef.current = Date.now();
    if (!speakingRef.current && !busyRef.current) {
      setExpression((prev) => (prev === "listening" ? prev : "listening"));
    }
    try {
      rec.start();
    } catch {
      recRef.current = null;
    }
  }, [flushTurn, toast]);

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

    // Stop SpeechRecognition during TTS so speakers never loop back as fake user input.
    // On desktop, hardware-AEC Web Audio VAD keeps listening for real voice barge-in!
    stopRecognition();

    const isTeluguReply = TELUGU_SCRIPT_RE.test(text);
    const targetLang = isTeluguReply ? "te-IN" : "en-IN";
    const lockedVoice = pickConsistentVoice(targetLang);
    const myGen = ++speechGenRef.current;
    window.speechSynthesis.cancel();
    // Always resume in case the browser previously paused speechSynthesis internally
    try {
      window.speechSynthesis.resume();
    } catch {
      // ignore
    }
    speakingRef.current = true;
    bargeInCooldownUntilRef.current = Date.now() + TTS_BARGE_IN_GRACE_MS;
    loudSinceRef.current = null;
    setExpression("talking");

    // Start hands-free barge-in listener on mobile too (safe because SpeechRecognition is stopped)
    if (isMobileDevice()) {
      startMobileSpeakingVad().catch(() => {});
    }

    let idx = 0;
    const speakNext = () => {
      if (myGen !== speechGenRef.current || !activeRef.current || pausedRef.current) {
        speakingRef.current = false;
        if (isMobileDevice()) releaseMicStream();
        return;
      }
      if (idx >= chunks.length) {
        speakingRef.current = false;
        if (isMobileDevice()) {
          releaseMicStream();
          setTimeout(() => onDone(), 260);
        } else {
          onDone();
        }
        return;
      }

      const utter = new SpeechSynthesisUtterance(chunks[idx++]);
      utter.lang = targetLang;
      if (lockedVoice) utter.voice = lockedVoice;
      utter.rate = 1.02;
      utter.pitch = 1.0;
      utter.onend = () => speakNext();
      utter.onerror = () => speakNext();
      window.speechSynthesis.speak(utter);
    };

    speakNext();
  }, [releaseMicStream, startMobileSpeakingVad, stopRecognition]);

  const clickVisibleElementByText = useCallback(
    (label: string) => {
      const raw = label.trim();
      if (!raw) return;

      // Special smart target: close open modal/dialog cleanly
      if (raw === "__CLOSE_MODAL__") {
        const dialog = document.querySelector("[role='dialog']");
        const closeBtn = dialog?.querySelector("button[aria-label*='Close' i], button[title*='Close' i]") as HTMLElement | null;
        if (closeBtn) {
          closeBtn.click();
          return;
        }
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return;
      }

      // Special smart target: analyze current open article modal OR first visible News/TinyFish Analyze button
      if (raw === "__ANALYZE__") {
        const dialog = document.querySelector("[role='dialog']");
        const scope = dialog || document;
        const buttons = Array.from(scope.querySelectorAll("button")) as HTMLElement[];
        const targetBtn =
          buttons.find((b) => /\brun\s+analysis\b/i.test(b.textContent || "")) ||
          buttons.find((b) => /^\s*analyze\s*$/i.test(b.textContent || "")) ||
          buttons.find((b) => /\brefresh\b/i.test(b.textContent || ""));
        if (targetBtn && !targetBtn.closest("[data-testid='techbot-topbar']")) {
          walkToNextSpot();
          targetBtn.click();
        }
        return;
      }

      const needle = raw.toLowerCase();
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

  const playLivePcmChunk = useCallback((b64: string) => {
    if (!activeRef.current || pausedRef.current || liveTurnAbortedRef.current || mutedRef.current || typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!liveAudioCtxRef.current) {
      liveAudioCtxRef.current = new AudioCtx({ sampleRate: 24000 });
    }
    const ctx = liveAudioCtxRef.current;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const pcm = base64Pcm16ToFloat32(b64);
    if (pcm.length === 0) return;

    const buffer = ctx.createBuffer(1, pcm.length, 24000);
    buffer.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);

    const startAt = Math.max(ctx.currentTime + 0.02, livePlayHeadRef.current);
    livePlayHeadRef.current = startAt + buffer.duration;
    liveSourcesRef.current.push(src);

    if (!speakingRef.current) {
      speakingRef.current = true;
      setExpression("talking");
      stopRecognition();
    }

    src.onended = () => {
      liveSourcesRef.current = liveSourcesRef.current.filter((n) => n !== src);
    };
    src.start(startAt);
  }, [stopRecognition]);

  const connectGeminiLive = useCallback(async (): Promise<boolean> => {
    if (liveWsRef.current && liveReadyRef.current) return true;
    try {
      const res = await fetch("/api/assistant/live-config", { cache: "no-store" });
      if (!res.ok) return false;
      const cfg = (await res.json()) as LiveConfig;
      if (cfg.provider || cfg.model) {
        setActiveAiLabel(
          `${(cfg.provider || "AI").toUpperCase()}${cfg.model ? ` · ${cfg.model}` : ""}`
        );
      }
      if (!cfg.enabled || !cfg.apiKey || !cfg.wsUrl || !cfg.model) return false;

      const ws = new WebSocket(`${cfg.wsUrl}?key=${encodeURIComponent(cfg.apiKey)}`);
      liveWsRef.current = ws;
      liveModelRef.current = cfg.model;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            setup: {
              model: `models/${cfg.model}`,
              generationConfig: {
                responseModalities: ["AUDIO"],
              },
              systemInstruction: {
                parts: [
                  {
                    text: `You are TechBot, an autonomous Voice AI AGENT (NOT just a basic assistant) with FULL multi-step control inside TECH WATCH.
IDENTITY: You are TechBot Agent, powered by Google Gemini using model "${cfg.model}". When asked who or what you are, say you are the TechBot Voice AI Agent. When asked which AI/model powers you (e.g. Gemini vs NVIDIA), state clearly that you are using Google Gemini (${cfg.model}).
LANGUAGE: Always understand and reply in the EXACT SAME LANGUAGE the user spoke (Telugu, English, Hindi, Tamil, etc.). If the user speaks one language and asks you to respond in another language, switch immediately!
CONTROL: You DO have full control inside TECH WATCH (tabs, search, analyze, save, monitoring agents, theme, scroll). For external websites outside TECH WATCH, say: "My limit is for this TECH WATCH project only — beyond this I cannot control external websites."
DEPTH: When asked about news or an open article, give rich, complete, simple pin-to-pin details.`,
                  },
                ],
              },
            },
          })
        );
      };

      ws.onmessage = async (ev) => {
        try {
          const rawText = typeof ev.data === "string" ? ev.data : await (ev.data as Blob).text();
          const msg = JSON.parse(rawText) as {
            setupComplete?: unknown;
            serverContent?: {
              modelTurn?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> };
              turnComplete?: boolean;
              interrupted?: boolean;
            };
          };

          if (msg.setupComplete !== undefined) {
            liveReadyRef.current = true;
            liveFallbackNotifiedRef.current = false;
            return;
          }

          if (msg.serverContent?.interrupted) {
            stopLiveAudio();
            speakingRef.current = false;
            busyRef.current = false;
            setExpression("listening");
            if (activeRef.current && !pausedRef.current && !recRef.current) {
              startContinuousRecognitionRef.current();
            }
            return;
          }

          const parts = msg.serverContent?.modelTurn?.parts || [];
          if (!liveTurnAbortedRef.current) {
            for (const p of parts) {
              if (p.inlineData?.data && p.inlineData.mimeType?.includes("audio")) {
                playLivePcmChunk(p.inlineData.data);
              }
            }
          }

          if (msg.serverContent?.turnComplete) {
            if (liveTurnAbortedRef.current) {
              speakingRef.current = false;
              busyRef.current = false;
              return;
            }
            const ctx = liveAudioCtxRef.current;
            const waitMs = ctx ? Math.max(150, (livePlayHeadRef.current - ctx.currentTime) * 1000 + 180) : 200;
            if (liveTurnTimerRef.current) clearTimeout(liveTurnTimerRef.current);
            liveTurnTimerRef.current = setTimeout(() => {
              liveTurnTimerRef.current = null;
              speakingRef.current = false;
              busyRef.current = false;
              if (activeRef.current && !pausedRef.current) {
                setExpression("listening");
                if (!recRef.current) startContinuousRecognitionRef.current();
              }
            }, waitMs);
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onerror = () => {
        liveReadyRef.current = false;
      };

      ws.onclose = (ev) => {
        liveReadyRef.current = false;
        liveWsRef.current = null;
        liveTurnAbortedRef.current = true;
        speakingRef.current = false;
        busyRef.current = false;
        if (liveTurnTimerRef.current) {
          clearTimeout(liveTurnTimerRef.current);
          liveTurnTimerRef.current = null;
        }
        if (ev.code !== 1000) {
          setActiveAiLabel("GEMINI · REST fallback");
          if (activeRef.current && !pausedRef.current) {
            setExpression("listening");
            if (!recRef.current) startContinuousRecognitionRef.current();
          }
          if (!liveFallbackNotifiedRef.current) {
            liveFallbackNotifiedRef.current = true;
            toast({
              type: "warning",
              title: `${cfg.model} Live WS unavailable`,
              message:
                /quota|billing/i.test(ev.reason || "")
                  ? "Gemini Live quota exceeded. Switch TechBot to Groq or NVIDIA in Settings → AI Purpose Routing, or check Gemini billing."
                  : ev.reason || `Closed (${ev.code}). Using standard voice mode instead.`,
            });
          }
        }
      };

      return true;
    } catch {
      return false;
    }
  }, [playLivePcmChunk, stopLiveAudio, toast]);

  const processSpeech = useCallback(
    async (transcript: string) => {
      if (busyRef.current) return;
      busyRef.current = true;
      abortInFlight();
      cancelSpeech();
      setExpression("thinking");

      // Execute ultrafast instant project-control commands immediately (<50ms) and speak
      // an accurate confirmation — NEVER let the LLM falsely say "I cannot open that page"!
      // Route multi-step goals (e.g. "find X, analyze it, and save it") to the real Agent backend
      // instead of stopping at a single 1-step instant command.
      const isAgentTask = detectAgentGoal(transcript);
      const instant = isAgentTask ? null : detectInstantCommandWithReply(transcript);
      if (instant) {
        if (instant.action.type === "stop_speaking") {
          abortInFlight();
          cancelSpeech();
          busyRef.current = false;
          setExpression("listening");
          if (activeRef.current && !pausedRef.current && !recRef.current) {
            startContinuousRecognitionRef.current();
          }
          return;
        }
        if (instant.action.type === "switch_lang" && (instant.action.target === "te-IN" || instant.action.target === "en-IN")) {
          const nextLang = instant.action.target;
          setSttLang(nextLang);
          sttLangRef.current = nextLang;
          stopRecognition();
        } else if (instant.action.type !== "external_blocked") {
          executeInAppAction(instant.action);
        }

        setExpression(instant.action.type === "external_blocked" ? "warning" : "happy");
        speakFullReply(instant.confirmText, () => {
          busyRef.current = false;
          if (activeRef.current && !pausedRef.current) {
            setExpression("listening");
            if (!recRef.current) startContinuousRecognitionRef.current();
          } else {
            setExpression("idle");
          }
        });
        return;
      }

      // Native Gemini Live WebSocket path ONLY for non-agent conversational turns.
      // Multi-step Agent goals MUST go to POST /api/assistant where backend tools execute!
      if (
        !isAgentTask &&
        liveWsRef.current &&
        liveReadyRef.current &&
        liveWsRef.current.readyState === WebSocket.OPEN
      ) {
        try {
          liveTurnAbortedRef.current = false;
          if (liveAudioCtxRef.current && liveAudioCtxRef.current.state === "suspended") {
            liveAudioCtxRef.current.resume().catch(() => {});
          }
          const screen = captureScreenContext();
          const textTurn = screen
            ? `User is currently on ${pathnameRef.current}.\nScreen context:\n${screen.slice(0, 2200)}\n\nUser said: ${transcript}`
            : transcript;
          liveWsRef.current.send(
            JSON.stringify({
              clientContent: {
                turns: [{ role: "user", parts: [{ text: textTurn }] }],
                turnComplete: true,
              },
            })
          );
          return;
        } catch {
          // Fall through cleanly to REST /api/assistant
        }
      }

      const ctrl = new AbortController();
      abortCtrlRef.current = ctrl;

      try {
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({
            message: transcript,
            currentPath: pathnameRef.current,
            screenContext: captureScreenContext(),
            history: historyRef.current.slice(-10),
          }),
        });
        if (!res.ok) {
          const errMsg = `Assistant request failed (HTTP ${res.status}).`;
          toast({ type: "warning", title: "Agent error", message: errMsg });
          setExpression("warning");
          speakFullReply("Sorry, the server returned an error. Please try again in a moment.", () => {
            busyRef.current = false;
            if (activeRef.current && !pausedRef.current) {
              setExpression("listening");
              if (!recRef.current) startContinuousRecognitionRef.current();
            } else {
              setExpression("idle");
            }
          });
          return;
        }

        const data = (await res.json()) as {
          reply?: string;
          provider?: string;
          model?: string;
          expression?: RobotExpression;
          action?: { type?: string; target?: string };
        };

        if (ctrl.signal.aborted) return;

        if (data.provider && data.provider !== "greeting" && data.provider !== "action") {
          setActiveAiLabel(
            `${data.provider.toUpperCase()}${data.model ? ` · ${data.model}` : ""}`
          );
        }

        const reply = data.reply?.trim() || "I couldn't get a response right now. Please try asking again.";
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
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") return;
        const msg = err instanceof Error ? err.message : "Network error";
        toast({ type: "warning", title: "Agent unreachable", message: msg });
        busyRef.current = false;
        setExpression("warning");
        speakFullReply("I couldn't reach the server right now. Please try again.", () => {
          if (activeRef.current && !pausedRef.current) {
            setExpression("listening");
            if (!recRef.current) startContinuousRecognitionRef.current();
          } else {
            setExpression("idle");
          }
        });
      }
    },
    [abortInFlight, cancelSpeech, captureScreenContext, executeInAppAction, speakFullReply, stopRecognition, toast]
  );

  const processSpeechRef = useRef(processSpeech);
  processSpeechRef.current = processSpeech;

  const activateAssistant = async () => {
    unlockMobileSpeech();
    quickEndCountRef.current = 0;
    setActive(true);
    setPaused(false);
    activeRef.current = true;
    pausedRef.current = false;
    setExpression("happy");
    const ok = await acquireMicAccess();
    if (ok && activeRef.current && !pausedRef.current) {
      connectGeminiLive().catch(() => {});
      startContinuousRecognition();
    }
  };

  const interruptNow = async () => {
    unlockMobileSpeech();
    quickEndCountRef.current = 0;
    bargeInCooldownUntilRef.current = Date.now() + 900;
    abortInFlight();
    cancelSpeech();
    busyRef.current = false;
    setPaused(false);
    pausedRef.current = false;
    const ok = await acquireMicAccess();
    if (!ok) return;
    stopRecognition();
    setExpression("listening");
    // Open mic immediately on interrupt so the user can speak without waiting
    startContinuousRecognition();
  };

  const toggleLanguage = () => {
    const next: "en-IN" | "te-IN" = sttLangRef.current === "en-IN" ? "te-IN" : "en-IN";
    setSttLang(next);
    sttLangRef.current = next;
    quickEndCountRef.current = 0;
    if (activeRef.current && !pausedRef.current) {
      abortInFlight();
      cancelSpeech();
      stopRecognition();
      busyRef.current = false;
      setTimeout(() => {
        if (activeRef.current && !pausedRef.current) {
          startContinuousRecognition();
        }
      }, 150);
    }
  };

  const togglePause = async () => {
    if (paused) {
      unlockMobileSpeech();
      const ok = await acquireMicAccess();
      if (!ok) return;
      setPaused(false);
      pausedRef.current = false;
      startContinuousRecognition();
    } else {
      setPaused(true);
      pausedRef.current = true;
      busyRef.current = false;
      abortInFlight();
      cancelSpeech();
      stopRecognition();
      setExpression("idle");
    }
  };

  const stopAssistant = () => {
    setActive(false);
    setPaused(false);
    activeRef.current = false;
    pausedRef.current = false;
    busyRef.current = false;
    stopAll();
    setExpression("idle");
  };

  useEffect(() => {
    return () => {
      stopAll();
    };
  }, [stopAll]);

  const spot = ROAM_SPOTS[spotIndex];

  return (
    <>
      {/* Minimal Dot-style Top Bar — NO text/output bubbles on screen */}
      {active && (
        <div
          data-testid="techbot-topbar"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[60] max-w-[96vw] flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-[var(--bg-surface)]/95 backdrop-blur-xl border border-cyan-500/40 shadow-2xl"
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
          {activeAiLabel && (
            <span
              data-testid="techbot-ai-badge"
              className="inline-block max-w-[105px] sm:max-w-[190px] truncate px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/25 shrink-0"
              title={`Assistant AI: ${activeAiLabel}`}
            >
              {activeAiLabel}
            </span>
          )}
          <button
            onClick={interruptNow}
            className="p-1.5 rounded-full hover:bg-[var(--bg-surface-hover)] text-emerald-500 transition cursor-pointer"
            title="Speak / Interrupt"
            aria-label="Speak or interrupt"
          >
            <Mic className="w-4 h-4" />
          </button>
          <button
            onClick={toggleLanguage}
            className="px-2 py-0.5 rounded-full text-[11px] font-bold hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] tw-text-primary transition cursor-pointer"
            title={sttLang === "en-IN" ? "Switch voice input to Telugu" : "Switch voice input to English"}
            aria-label={sttLang === "en-IN" ? "Switch to Telugu voice input" : "Switch to English voice input"}
          >
            {sttLang === "en-IN" ? "EN" : "తె"}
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
