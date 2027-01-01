import { describe, expect, it } from "vitest";
import { detectAgentGoal, extractAgentPlan } from "../../src/lib/assistant/agent";

describe("TechBot Multi-Step Voice AI Agent", () => {
  it("detects multi-step agent goals accurately", () => {
    expect(
      detectAgentGoal("Find the latest news about Nvidia investing in Nokia, analyze it, and save it to Saved News")
    ).toBe(true);
    expect(detectAgentGoal("Monitor free Gemini API updates daily")).toBe(true);
    expect(detectAgentGoal("Create an agent to track OpenAI safety releases")).toBe(true);
    expect(detectAgentGoal("Search for Claude outage and explain it simply")).toBe(true);
  });

  it("does NOT trigger agent mode on simple greetings or single commands", () => {
    expect(detectAgentGoal("hlo")).toBe(false);
    expect(detectAgentGoal("open news")).toBe(false);
    expect(detectAgentGoal("dark mode")).toBe(false);
    expect(detectAgentGoal("stop")).toBe(false);
  });

  it("extracts accurate multi-step plans from natural voice requests", () => {
    const plan = extractAgentPlan(
      "Find the latest news about Nvidia investing in Nokia, analyze the top article, save it to Saved News, and explain it simply"
    );
    expect(plan.wantsSearch).toBe(true);
    expect(plan.wantsAnalyze).toBe(true);
    expect(plan.wantsSave).toBe(true);
    expect(plan.searchQuery.toLowerCase()).toContain("nvidia");
    expect(plan.searchQuery.toLowerCase()).toContain("nokia");
  });

  it("extracts monitoring intent cleanly", () => {
    const plan = extractAgentPlan("Monitor free Gemini API quota changes daily");
    expect(plan.wantsMonitor).toBe(true);
    expect(plan.searchQuery.toLowerCase()).toContain("gemini");
  });
});
