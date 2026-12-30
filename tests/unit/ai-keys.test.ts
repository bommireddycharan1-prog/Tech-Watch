import { describe, it, expect } from "vitest";
import { decryptApiKey, encryptApiKey, maskApiKey } from "@/lib/ai/crypto";
import { SUPPORTED_PROVIDERS } from "@/lib/ai/pool";

describe("Multi-Key AI Encryption & Provider Pool", () => {
  it("supports all 5 requested providers (OpenAI, Gemini, NVIDIA, Cloudflare, Groq)", () => {
    const ids = SUPPORTED_PROVIDERS.map((p) => p.id);
    expect(ids).toContain("openai");
    expect(ids).toContain("gemini");
    expect(ids).toContain("nvidia");
    expect(ids).toContain("cloudflare");
    expect(ids).toContain("groq");
  });

  it("encrypts and decrypts API keys cleanly with AES-256-GCM", () => {
    const sample = "gsk_test_example_secret_key_1234567890";
    const encrypted = encryptApiKey(sample);
    expect(encrypted).not.toContain(sample);
    expect(encrypted.split(":").length).toBe(3);
    expect(decryptApiKey(encrypted)).toBe(sample);
  });

  it("masks API keys safely for UI display", () => {
    expect(maskApiKey("sk-proj-1234567890abcdef")).toBe("sk-p…cdef");
    expect(maskApiKey("short")).toBe("••••");
  });
});
