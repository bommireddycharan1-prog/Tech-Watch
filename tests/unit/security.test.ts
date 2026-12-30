import { describe, it, expect, beforeEach } from "vitest";
import { sanitizeExternalUrl, stripHtml, sanitizeErrorMessage } from "@/lib/security";
import { checkRateLimit, resetRateLimitsForTest } from "@/lib/rate-limit";
import { registerSchema, researchTaskCreateSchema, sourceCreateSchema } from "@/lib/validators";

describe("Security Controls", () => {
  beforeEach(() => resetRateLimitsForTest());

  it("blocks dangerous URL schemes and private SSRF hosts", () => {
    expect(sanitizeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeExternalUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(sanitizeExternalUrl("http://127.0.0.1:8080/admin", { blockPrivateHosts: true })).toBeNull();
    expect(sanitizeExternalUrl("http://169.254.169.254/latest/meta-data", { blockPrivateHosts: true })).toBeNull();
    expect(sanitizeExternalUrl("http://localhost:3000/api", { blockPrivateHosts: true })).toBeNull();
    expect(sanitizeExternalUrl("https://openai.com/news/rss.xml", { blockPrivateHosts: true })).toBe(
      "https://openai.com/news/rss.xml"
    );
  });

  it("strips script/style tags and HTML safely", () => {
    const out = stripHtml("<script>evil()</script><b>Hello</b> &amp; world");
    expect(out).toBe("Hello & world");
  });

  it("redacts connection strings from error messages", () => {
    const msg = sanitizeErrorMessage(new Error("Failed connecting to postgres://admin:secret@db:5432/prod"));
    expect(msg).not.toContain("secret");
    expect(msg).toContain("[redacted-url]");
  });

  it("enforces sliding-window rate limits", () => {
    const r1 = checkRateLimit("ip:1", 2, 60_000);
    const r2 = checkRateLimit("ip:1", 2, 60_000);
    const r3 = checkRateLimit("ip:1", 2, 60_000);
    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(false);
    expect(r3.remaining).toBe(0);
  });
});

describe("Input Validation Schemas", () => {
  it("validates user registration passwords", () => {
    expect(registerSchema.safeParse({ name: "Ada", email: "ada@example.com", password: "weak" }).success).toBe(false);
    expect(registerSchema.safeParse({ name: "Ada", email: "ada@example.com", password: "StrongPassword1" }).success).toBe(true);
  });

  it("validates research task creation", () => {
    expect(
      researchTaskCreateSchema.safeParse({
        title: "AI Agent Watch",
        objective: "Monitor all new open-source coding agents weekly.",
      }).success
    ).toBe(true);
    expect(researchTaskCreateSchema.safeParse({ title: "A", objective: "short" }).success).toBe(false);
  });

  it("rejects invalid source URLs", () => {
    expect(sourceCreateSchema.safeParse({ name: "Bad", type: "RSS", url: "not-a-url" }).success).toBe(false);
  });
});
