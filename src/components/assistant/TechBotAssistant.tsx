"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProviders";

type RobotExpression =
  | "idle"
  | "listening"
  | "thinking"
  | "talking"
  | "happy"
  | "warning"
  | "walking";

interface ChatLine {
  role: "user" | "assistant";
  content: string;
  provider?: string;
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

// Safe screen coordinates (bottom/right offsets) the robot can walk between
const ROBOT_SPOTS = [
  { bottom: 20, right: 20 },
  { bottom: 20, right: 120 },
  { bottom: 88, right: 24 },
  { bottom: 20, right: 210 },
];

function RobotFaceSvg({ expression, size = 44 }: { expression: RobotExpression; size?: number }) {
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
            ? "animate-pulse"
            : ""
      }
    >
      {/* Antenna */}
      <line x1="32" y1="6" x2="32" y2="15" stroke={antennaColor} strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="5.5" r="4" fill={antennaColor}>
        {(expression === "listening" || expression === "talking") && (
          <animate attributeName="r" values="3;5.5;3" dur="1s" repeatCount="indefinite" />
        )}
      </circle>

      {/* Side ears */}
      <rect x="6" y="26" width="6" height="14" rx="3" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.5" />
      <rect x="52" y="26" width="6" height="14" rx="3" fill="#1e293b" stroke="#38bdf8" strokeWidth="1.5" />

      {/* Head */}
      <rect
        x="11"
        y="15"
        width="42"
        height="34"
        rx="12"
        fill="#0f172a"
        stroke={eyeColor}
        strokeWidth="2.5"
      />

      {/* Visor */}
      <rect x="16" y="22" width="32" height="18" rx="6" fill="#070b14" />

      {/* Expressive Eyes */}
      {expression === "happy" ? (
        <>
          <path d="M21 33 Q25 27 29 33" fill="none" stroke={eyeColor} strokeWidth="3" strokeLinecap="round" />
          <path d="M35 33 Q39 27 43 33" fill="none" stroke={eyeColor} strokeWidth="3" strokeLinecap="round" />
        </>
      ) : expression === "thinking" ? (
        <>
          <circle cx="24" cy="31" r="3" fill={eyeColor}>
            <animate attributeName="cx" values="23;27;23" dur="1.6s" repeatCount="indefinite" />
          </circle>
          <circle cx="40" cy="31" r="3" fill={eyeColor}>
            <animate attributeName="cx" values="39;43;39" dur="1.6s" repeatCount="indefinite" />
          </circle>
        </>
      ) : (
        <>
          <rect
            x="21"
            y={expression === "listening" ? "26" : "28"}
            width="7"
            height={expression === "listening" ? "10" : "7"}
            rx="3.5"
            fill={eyeColor}
          />
          <rect
            x="36"
            y={expression === "listening" ? "26" : "28"}
            width="7"
            height={expression === "listening" ? "10" : "7"}
            rx="3.5"
            fill={eyeColor}
          />
        </>
      )}

      {/* Simple glowing chin status bar (no lip sync needed) */}
      <rect
        x="25"
        y="43.5"
        width="14"
        height="2.5"
        rx="1.25"
        fill={eyeColor}
        opacity={expression === "talking" ? "1" : "0.45"}
      />

      {/* Little walking feet */}
      <rect x="20" y="51" width="9" height="5" rx="2.5" fill="#1e293b" stroke={eyeColor} strokeWidth="1.2" />
      <rect x="35" y="51" width="9" height="5" rx="2.5" fill="#1e293b" stroke={eyeColor} strokeWidth="1.2" />
    </svg>
  );
}

export function TechBotAssistant() {
  const router = useRouter();
  const pathname = usePathname();
  const { setTheme, toast } = useApp();

  const [open, setOpen] = useState(false);
  const [expression, setExpression] = useState<RobotExpression>("idle");
  const [spotIndex, setSpotIndex] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [listening, setListening] = useState(false);
  const [continuous, setContinuous] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatLine[]>([
    {
      role: "assistant",
      content:
        "Hi! I'm TechBot. Talk or type to me in any language — I can open any page, explain AI news (OpenAI, Claude, NVIDIA, Gemini, Groq), or give predictions!",
    },
  ]);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const continuousRef = useRef(false);
  continuousRef.current = continuous;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);

  const walkToNextSpot = useCallback(() => {
    setSpotIndex((prev) => (prev + 1) % ROBOT_SPOTS.length);
  }, []);

  const speak = useCallback(
    (text: string, onDone?: () => void) => {
      if (!voiceEnabled || typeof window === "undefined" || !("speechSynthesis" in window)) {
        onDone?.();
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 1.03;
        utter.onstart = () => setExpression("talking");
        utter.onend = () => {
          setExpression("idle");
          onDone?.();
        };
        utter.onerror = () => {
          setExpression("idle");
          onDone?.();
        };
        window.speechSynthesis.speak(utter);
      } catch {
        onDone?.();
      }
    },
    [voiceEnabled]
  );

  const executeInAppAction = useCallback(
    (action?: { type?: string; target?: string }) => {
      if (!action || !action.type || action.type === "none") return;

      if (action.type === "navigate" && action.target && action.target.startsWith("/")) {
        walkToNextSpot();
        router.push(action.target);
        toast({ type: "info", title: `TechBot navigated to ${action.target}` });
      } else if (action.type === "search" && action.target) {
        walkToNextSpot();
        router.push(`/search?q=${encodeURIComponent(action.target)}`);
      } else if (action.type === "theme" && (action.target === "dark" || action.target === "light")) {
        setTheme(action.target);
        toast({ type: "success", title: `Switched to ${action.target} mode` });
      } else if (action.type === "scroll") {
        walkToNextSpot();
        if (action.target === "top") window.scrollTo({ top: 0, behavior: "smooth" });
        else if (action.target === "bottom")
          window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
        else if (action.target === "up") window.scrollBy({ top: -480, behavior: "smooth" });
        else window.scrollBy({ top: 480, behavior: "smooth" });
      }
    },
    [router, setTheme, toast, walkToNextSpot]
  );

  const startListening = useCallback(() => {
    if (typeof window === "undefined") return;
    const SR =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance })
        .webkitSpeechRecognition;

    if (!SR) {
      toast({
        type: "warning",
        title: "Voice input not supported",
        message: "Use Chrome/Edge for voice commands, or type below.",
      });
      return;
    }

    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }

    const rec = new SR();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = ""; // Auto-follows browser / spoken language
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) {
        handleSendRef.current(transcript);
      }
    };
    rec.onerror = () => {
      setListening(false);
      setExpression("idle");
    };
    rec.onend = () => {
      setListening(false);
    };

    recognitionRef.current = rec;
    setListening(true);
    setExpression("listening");
    rec.start();
  }, [toast]);

  const sendMessage = useCallback(
    async (textToSend: string) => {
      const trimmed = textToSend.trim();
      if (!trimmed || busy) return;
      setInput("");
      setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
      setBusy(true);
      setExpression("thinking");

      try {
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: trimmed,
            currentPath: pathname,
            history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
          }),
        });
        const data = (await res.json()) as {
          reply?: string;
          expression?: RobotExpression;
          action?: { type?: string; target?: string };
          provider?: string;
        };

        const reply = data.reply || "Done!";
        setMessages((prev) => [...prev, { role: "assistant", content: reply, provider: data.provider }]);
        setExpression(data.expression || "happy");
        executeInAppAction(data.action);

        speak(reply, () => {
          if (continuousRef.current) {
            setTimeout(() => startListening(), 400);
          }
        });
      } catch {
        setExpression("warning");
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: "Sorry, I hit a connection snag. Please try again." },
        ]);
      } finally {
        setBusy(false);
      }
    },
    [busy, pathname, messages, executeInAppAction, speak, startListening]
  );

  const handleSendRef = useRef(sendMessage);
  handleSendRef.current = sendMessage;

  const toggleVoiceMode = () => {
    if (listening || continuous) {
      setContinuous(false);
      setListening(false);
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      setExpression("idle");
    } else {
      setContinuous(true);
      startListening();
    }
  };

  const spot = ROBOT_SPOTS[spotIndex];

  return (
    <>
      {/* Floating Robot-Faced Icon (Always visible on ALL pages) */}
      {!open && (
        <button
          onClick={() => {
            setOpen(true);
            setExpression("happy");
          }}
          style={{ bottom: `${spot.bottom}px`, right: `${spot.right}px` }}
          className="fixed z-50 flex items-center gap-2 p-2 rounded-full bg-[var(--bg-surface)] border border-blue-500/50 shadow-2xl shadow-blue-900/50 hover:scale-105 transition-all duration-700 cursor-pointer"
          aria-label="Open TechBot Voice AI Assistant"
          title="Open TechBot AI Assistant"
        >
          <RobotFaceSvg expression="idle" size={44} />
        </button>
      )}

      {/* Active Walking Robot & Compact Voice Dock */}
      {open && (
        <div className="fixed bottom-4 right-4 z-50 w-[340px] max-w-[calc(100vw-2rem)] tw-surface rounded-2xl border border-blue-500/40 shadow-2xl flex flex-col overflow-hidden">
          {/* Header with Live Animated Expressive Robot */}
          <div className="flex items-center justify-between px-3.5 py-2.5 bg-gradient-to-r from-blue-600/15 to-cyan-500/10 border-b border-[var(--border-subtle)]">
            <div className="flex items-center gap-2.5">
              <div
                onClick={walkToNextSpot}
                title="Click to make TechBot move"
                className="cursor-pointer transition-transform duration-500"
              >
                <RobotFaceSvg expression={expression} size={38} />
              </div>
              <div>
                <div className="text-xs font-bold tw-text-primary leading-tight">
                  TechBot <span className="text-cyan-400 font-mono text-[10px]">VOICE AI</span>
                </div>
                <div className="text-[10px] tw-text-muted capitalize">
                  {listening ? "Listening…" : busy ? "Thinking…" : expression}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setVoiceEnabled((v) => !v)}
                className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-hover)] tw-text-secondary cursor-pointer"
                title={voiceEnabled ? "Mute voice output" : "Unmute voice output"}
              >
                {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={() => {
                  setContinuous(false);
                  setOpen(false);
                  try {
                    recognitionRef.current?.stop();
                  } catch {
                    // ignore
                  }
                }}
                className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-hover)] tw-text-secondary cursor-pointer"
                aria-label="Minimize TechBot"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="p-3 space-y-2 max-h-64 overflow-y-auto text-xs bg-[var(--bg-canvas)]/60">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`p-2.5 rounded-xl leading-relaxed ${
                  m.role === "user"
                    ? "bg-blue-600/20 border border-blue-500/30 ml-6 tw-text-primary"
                    : "bg-[var(--bg-surface)] border border-[var(--border-subtle)] mr-4 tw-text-primary"
                }`}
              >
                {m.content}
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          {/* Input + Continuous Voice Button */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="p-2.5 border-t border-[var(--border-subtle)] flex items-center gap-2 bg-[var(--bg-surface)]"
          >
            <button
              type="button"
              onClick={toggleVoiceMode}
              className={`p-2 rounded-xl border transition cursor-pointer shrink-0 ${
                continuous || listening
                  ? "bg-emerald-500/20 border-emerald-500 text-emerald-400 animate-pulse"
                  : "bg-[var(--bg-canvas)] border-[var(--border-subtle)] tw-text-secondary hover:text-blue-400"
              }`}
              title={continuous ? "Stop continuous voice chat" : "Start continuous voice chat"}
            >
              {continuous || listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask or command in any language…"
              className="flex-1 min-w-0 bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-xl px-3 py-1.5 text-xs tw-text-primary placeholder:tw-text-muted focus:outline-none focus:border-blue-500/60"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="p-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-40 cursor-pointer shrink-0"
              aria-label="Send message"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
