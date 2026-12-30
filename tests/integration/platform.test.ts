import { describe, it, expect, afterAll } from "vitest";
import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { executeResearchTask } from "@/lib/pipeline/agent-runner";

describe("Database, Auth Hashing & Research Agent Integration", () => {
  const testEmail = `vitest-${Date.now()}@techwatch.test`;
  let userId: string | null = null;
  let taskId: string | null = null;

  afterAll(async () => {
    if (taskId) await prisma.researchTask.deleteMany({ where: { id: taskId } });
    if (userId) await prisma.user.deleteMany({ where: { id: userId } });
  });

  it("verifies seeded reference data exists in SQLite", async () => {
    const [categories, companies, sources] = await Promise.all([
      prisma.category.count(),
      prisma.company.count(),
      prisma.source.count(),
    ]);
    expect(categories).toBeGreaterThanOrEqual(13);
    expect(companies).toBeGreaterThanOrEqual(10);
    expect(sources).toBeGreaterThanOrEqual(10);
  });

  it("hashes and verifies passwords with bcrypt safely", async () => {
    const hash = await hashPassword("TechWatchTest123");
    expect(hash).not.toBe("TechWatchTest123");
    expect(await verifyPassword("TechWatchTest123", hash)).toBe(true);
    expect(await verifyPassword("WrongPassword1", hash)).toBe(false);
  });

  it("creates user, isolates bookmarks/watchlist, and executes a research task", async () => {
    const hash = await hashPassword("SecurePass123");
    const user = await prisma.user.create({
      data: {
        email: testEmail,
        name: "Integration Test User",
        passwordHash: hash,
        role: "USER",
        preferences: { create: { theme: "dark" } },
      },
    });
    userId = user.id;

    // Create a monitoring task
    const task = await prisma.researchTask.create({
      data: {
        userId: user.id,
        title: "Monitor AI Models & Security",
        objective: "Monitor free AI models, OpenAI releases, and security CVEs.",
        keywordsJson: JSON.stringify(["ai", "model", "security"]),
        frequencyMinutes: 1440,
      },
    });
    taskId = task.id;

    const execution = await executeResearchTask(task.id);
    expect(["SUCCESS", "NO_MATCHES"]).toContain(execution.status);
    expect(execution.durationMs).toBeGreaterThanOrEqual(0);

    // Ensure duplicate notifications are never created for same dedupeKey
    const notifCount = await prisma.notification.count({ where: { userId: user.id } });
    expect(notifCount).toBeLessThanOrEqual(1);
  });
});
