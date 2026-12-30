import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1).default("file:./dev.db"),
  SESSION_SECRET: z.string().optional(),
  AI_PROVIDER: z.enum(["none", "openai", "anthropic", "gemini"]).default("none"),
  AI_API_KEY: z.string().optional(),
  AI_BASE_URL: z.string().optional(),
  AI_MODEL: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  GITHUB_TOKEN: z.string().optional(),
  CRON_SECRET: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().default("ResolveDesk <verify@mythai.sbs>"),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(120),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  WORKER_INTERVAL_MINUTES: z.coerce.number().int().positive().default(30),
});

export type AppEnv = z.infer<typeof envSchema>;

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Environment validation issues:", parsed.error.flatten().fieldErrors);
    cachedEnv = envSchema.parse({});
    return cachedEnv;
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

export function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 16 && !secret.startsWith("replace-with-")) {
    return secret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set to a strong random string (>= 16 chars) in production.");
  }
  // Ephemeral deterministic dev fallback scoped to process only
  return "tech-watch-dev-only-session-key-change-in-production";
}

export function getAIStatusInfo() {
  const env = getEnv();
  const provider = env.AI_PROVIDER;
  const hasOpenAI = Boolean(env.OPENAI_API_KEY || (provider === "openai" && env.AI_API_KEY));
  const hasAnthropic = Boolean(env.ANTHROPIC_API_KEY || (provider === "anthropic" && env.AI_API_KEY));
  const hasGemini = Boolean(env.GEMINI_API_KEY || (provider === "gemini" && env.AI_API_KEY));

  let activeProvider: string = "none";
  let configured = false;
  let model: string | null = null;

  if (provider === "openai" && hasOpenAI) {
    activeProvider = "openai";
    configured = true;
    model = env.AI_MODEL || "gpt-4o-mini";
  } else if (provider === "anthropic" && hasAnthropic) {
    activeProvider = "anthropic";
    configured = true;
    model = env.AI_MODEL || "claude-3-5-sonnet-latest";
  } else if (provider === "gemini" && hasGemini) {
    activeProvider = "gemini";
    configured = true;
    model = env.AI_MODEL || "gemini-2.5-flash";
  } else if (provider === "none") {
    if (env.OPENAI_API_KEY) {
      activeProvider = "openai";
      configured = true;
      model = env.AI_MODEL || "gpt-4o-mini";
    } else if (env.ANTHROPIC_API_KEY) {
      activeProvider = "anthropic";
      configured = true;
      model = env.AI_MODEL || "claude-3-5-sonnet-latest";
    } else if (env.GEMINI_API_KEY) {
      activeProvider = "gemini";
      configured = true;
      model = env.AI_MODEL || "gemini-2.5-flash";
    }
  }

  return {
    configured,
    activeProvider,
    model,
    integrations: {
      githubTokenConfigured: Boolean(env.GITHUB_TOKEN),
      resendConfigured: Boolean(env.RESEND_API_KEY && !env.RESEND_API_KEY.startsWith("replace-with-")),
      openaiConfigured: hasOpenAI,
      anthropicConfigured: hasAnthropic,
      geminiConfigured: hasGemini,
      cronSecretConfigured: Boolean(env.CRON_SECRET && !env.CRON_SECRET.startsWith("replace-with-")),
    },
  };
}
