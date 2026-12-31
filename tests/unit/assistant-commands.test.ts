import { describe, expect, it } from "vitest";
import { detectInstantCommand, detectInstantCommandWithReply } from "../../src/lib/assistant/commands";

describe("TechBot instant project-control commands", () => {
  it("opens every requested project tab/page immediately", () => {
    expect(detectInstantCommand("open news")).toEqual({ type: "navigate", target: "/news" });
    expect(detectInstantCommand("go to settings")).toEqual({ type: "navigate", target: "/settings" });
    expect(detectInstantCommand("show AI models")).toEqual({ type: "navigate", target: "/ai-centre" });
    expect(detectInstantCommand("take me to risk radar")).toEqual({ type: "navigate", target: "/risk-radar" });
    expect(detectInstantCommand("open research engine")).toEqual({ type: "navigate", target: "/research" });
    expect(detectInstantCommand("open admin console")).toEqual({ type: "navigate", target: "/admin" });
    expect(detectInstantCommand("go to home")).toEqual({ type: "navigate", target: "/" });
  });

  it("handles search bar commands cleanly", () => {
    expect(detectInstantCommand("search for OpenAI Skydive")).toEqual({
      type: "search",
      target: "OpenAI Skydive",
    });
    expect(detectInstantCommand("find news about NVIDIA Blackwell in the search bar")).toEqual({
      type: "search",
      target: "NVIDIA Blackwell",
    });
  });

  it("triggers smart analyze, listen all, save, and close commands", () => {
    expect(detectInstantCommand("analyze this article")).toEqual({
      type: "click_text",
      target: "__ANALYZE__",
    });
    expect(detectInstantCommand("run analysis")).toEqual({
      type: "click_text",
      target: "__ANALYZE__",
    });
    expect(detectInstantCommand("listen all")).toEqual({
      type: "click_text",
      target: "Listen All",
    });
    expect(detectInstantCommand("close this modal")).toEqual({
      type: "click_text",
      target: "__CLOSE_MODAL__",
    });
    expect(detectInstantCommand("save this article")).toEqual({
      type: "click_text",
      target: "Save",
    });
  });

  it("handles theme, scroll, history, refresh, notifications, and ingestion", () => {
    expect(detectInstantCommand("switch to dark mode")).toEqual({ type: "theme", target: "dark" });
    expect(detectInstantCommand("light theme")).toEqual({ type: "theme", target: "light" });
    expect(detectInstantCommand("scroll down")).toEqual({ type: "scroll", target: "down" });
    expect(detectInstantCommand("scroll to the top")).toEqual({ type: "scroll", target: "top" });
    expect(detectInstantCommand("go back")).toEqual({ type: "history", target: "back" });
    expect(detectInstantCommand("refresh this page")).toEqual({ type: "refresh" });
    expect(detectInstantCommand("mark all alerts read")).toEqual({
      type: "mark_notifications_read",
    });
    expect(detectInstantCommand("run live ingestion")).toEqual({ type: "ingest" });
  });

  it("handles voice language switches and blocks external websites with clear limit message", () => {
    const te = detectInstantCommandWithReply("respond in Telugu");
    expect(te?.action).toEqual({ type: "switch_lang", target: "te-IN" });
    const en = detectInstantCommandWithReply("speak in English");
    expect(en?.action).toEqual({ type: "switch_lang", target: "en-IN" });
    const ext = detectInstantCommandWithReply("open YouTube");
    expect(ext?.action.type).toBe("external_blocked");
    expect(ext?.confirmText.toLowerCase()).toContain("project only");
  });

  it("enforces strict open <anything> rule inside TECH WATCH (pages, companies, fallback search)", () => {
    expect(detectInstantCommandWithReply("open OpenAI")).toEqual({
      action: { type: "navigate", target: "/companies/openai" },
      confirmText: "Opening OpenAI.",
    });
    expect(detectInstantCommandWithReply("open NVIDIA")).toEqual({
      action: { type: "navigate", target: "/companies/nvidia" },
      confirmText: "Opening NVIDIA.",
    });
    expect(detectInstantCommandWithReply("open Groq")).toEqual({
      action: { type: "navigate", target: "/companies/groq" },
      confirmText: "Opening Groq.",
    });
    expect(detectInstantCommandWithReply("open quantum chips")).toEqual({
      action: { type: "search", target: "quantum chips" },
      confirmText: "Opening results for quantum chips.",
    });
  });

  it("returns crisp confirmation text for dashboard navigation", () => {
    const res = detectInstantCommandWithReply("open dashboard");
    expect(res?.action).toEqual({ type: "navigate", target: "/" });
    expect(res?.confirmText).toBe("Opening Overview Dashboard.");
  });

  it("returns null for normal conversational questions so AI responds naturally", () => {
    expect(detectInstantCommand("what do you see on the screen right now?")).toBeNull();
    expect(detectInstantCommand("which AI are you using Gemini or NVIDIA?")).toBeNull();
    expect(detectInstantCommand("hlo")).toBeNull();
  });
});
