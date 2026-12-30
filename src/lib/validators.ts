import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().toLowerCase().email("Valid email address is required").max(160),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128)
    .regex(/[A-Za-z]/, "Password must contain a letter")
    .regex(/\d/, "Password must contain a number"),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Valid email is required"),
  password: z.string().min(1, "Password is required").max(128),
});

export const resetRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
});

export const verifyEmailOtpSchema = z.object({
  email: z.string().trim().toLowerCase().email("Valid email is required"),
  otp: z.string().trim().regex(/^\d{6}$/, "OTP must be a 6-digit code"),
});

export const resendOtpSchema = z.object({
  email: z.string().trim().toLowerCase().email("Valid email is required"),
  purpose: z.enum(["VERIFY_EMAIL", "RESET_PASSWORD"]),
});

export const resetConfirmSchema = z.object({
  email: z.string().trim().toLowerCase().email("Valid email is required"),
  otp: z.string().trim().regex(/^\d{6}$/, "OTP must be a 6-digit code"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128)
    .regex(/[A-Za-z]/, "Password must contain a letter")
    .regex(/\d/, "Password must contain a number"),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128)
    .regex(/[A-Za-z]/, "Password must contain a letter")
    .regex(/\d/, "Password must contain a number"),
});

export const preferencesSchema = z.object({
  theme: z.enum(["dark", "light"]).optional(),
  emailNotifications: z.boolean().optional(),
  inAppNotifications: z.boolean().optional(),
  briefingFrequency: z.enum(["daily", "weekly", "off"]).optional(),
  notifyNewModels: z.boolean().optional(),
  notifyProductLaunch: z.boolean().optional(),
  notifySecurityAlerts: z.boolean().optional(),
  notifyPriceChanges: z.boolean().optional(),
  notifyResearchTasks: z.boolean().optional(),
  defaultCategories: z.array(z.string().max(60)).max(20).optional(),
});

export const bookmarkCreateSchema = z.object({
  entityType: z.enum(["ARTICLE", "MODEL", "PRODUCT", "REPOSITORY", "PAPER"]),
  entityId: z.string().min(1).max(120),
  title: z.string().trim().min(1).max(300),
  url: z.string().url().max(1000).optional().nullable(),
  sourceName: z.string().max(120).optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
});

export const watchlistCreateSchema = z.object({
  entityType: z.enum(["COMPANY", "MODEL", "PRODUCT", "REPOSITORY", "TECHNOLOGY", "TOPIC"]),
  entityId: z.string().min(1).max(120),
  label: z.string().trim().min(1).max(160),
});

export const researchTaskCreateSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(160),
  objective: z.string().trim().min(10, "Objective must describe what to monitor").max(1500),
  categories: z.array(z.string().max(60)).max(13).default([]),
  keywords: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  sources: z.array(z.string().max(80)).max(20).default([]),
  frequencyMinutes: z.coerce.number().int().min(15).max(10080).default(1440),
  notifyOnMatch: z.boolean().default(true),
});

export const researchTaskUpdateSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  objective: z.string().trim().min(10).max(1500).optional(),
  categories: z.array(z.string().max(60)).max(13).optional(),
  keywords: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  frequencyMinutes: z.coerce.number().int().min(15).max(10080).optional(),
  notifyOnMatch: z.boolean().optional(),
  status: z.enum(["ACTIVE", "PAUSED"]).optional(),
});

export const researchQuerySchema = z.object({
  question: z.string().trim().min(3, "Please enter a research question").max(1200),
  sessionId: z.string().optional(),
});

export const sourceCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  type: z.enum(["RSS", "ATOM", "GITHUB", "ARXIV", "HACKERNEWS", "OPENROUTER", "ADVISORIES", "API"]),
  url: z.string().url().max(500),
  categoryId: z.string().optional().nullable(),
  enabled: z.boolean().default(true),
  frequencyMinutes: z.coerce.number().int().min(15).max(10080).default(60),
  rateLimitNote: z.string().max(300).optional().nullable(),
  isOfficial: z.boolean().default(false),
});

export const sourceUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  url: z.string().url().max(500).optional(),
  categoryId: z.string().optional().nullable(),
  enabled: z.boolean().optional(),
  frequencyMinutes: z.coerce.number().int().min(15).max(10080).optional(),
  rateLimitNote: z.string().max(300).optional().nullable(),
});

export const userRoleUpdateSchema = z.object({
  role: z.enum(["USER", "ANALYST", "ADMIN"]).optional(),
  isActive: z.boolean().optional(),
});

export const productCreateSchema = z.object({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().min(10).max(2000),
  companyName: z.string().trim().min(1).max(120),
  category: z.enum([
    "AI_APP",
    "SAAS",
    "DEV_TOOL",
    "API",
    "FRAMEWORK",
    "CLOUD",
    "HARDWARE",
    "GADGET",
    "MOBILE",
    "AUTOMATION",
    "PRODUCTIVITY",
  ]),
  officialUrl: z.string().url().max(500),
  announcementUrl: z.string().url().max(500).optional().nullable(),
  pricingInfo: z.string().max(300).optional().nullable(),
  pricingModel: z.enum(["FREE", "FREEMIUM", "PAID", "OPEN_SOURCE", "UNKNOWN"]).default("UNKNOWN"),
  features: z.array(z.string().max(200)).max(20).default([]),
  targetAudience: z.string().max(240).optional().nullable(),
  sourceName: z.string().max(120).default("Manual Entry"),
  launchedAt: z.string().datetime().optional(),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
