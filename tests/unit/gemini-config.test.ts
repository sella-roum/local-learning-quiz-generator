import { describe, it, expect, beforeEach, afterEach } from "vitest";

// Save original env vars to restore
const KEYS = [
  "GEMINI_PRIMARY_MODEL",
  "GEMINI_FALLBACK_MODEL",
  "GEMINI_ENABLE_THINKING",
  "GEMINI_THINKING_BUDGET",
] as const;

function clearEnv() {
  for (const key of KEYS) {
    delete process.env[key];
  }
}

function restoreEnv(saved: Record<string, string | undefined>) {
  for (const key of KEYS) {
    const val = saved[key];
    if (val === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = val;
    }
  }
}

function saveEnv(): Record<string, string | undefined> {
  const saved: Record<string, string | undefined> = {};
  for (const key of KEYS) {
    saved[key] = process.env[key];
  }
  return saved;
}

// Helper to re-import module and get config
async function getConfig() {
  const mod = await import("@/lib/server/gemini-config");
  return mod.getGeminiModelConfig();
}

describe("gemini-config default values", () => {
  let saved: Record<string, string | undefined>;

  beforeEach(() => {
    saved = saveEnv();
    clearEnv();
  });

  afterEach(() => {
    restoreEnv(saved);
  });

  it("defaults primary model to gemini-3.5-flash", async () => {
    const config = await getConfig();
    expect(config.modelIdsToTry[0]).toBe("gemini-3.5-flash");
  });

  it("defaults fallback model to gemini-3.1-flash-lite", async () => {
    const config = await getConfig();
    expect(config.modelIdsToTry[1]).toBe("gemini-3.1-flash-lite");
  });

  it("has exactly 2 models to try by default", async () => {
    const config = await getConfig();
    expect(config.modelIdsToTry).toHaveLength(2);
  });

  it("defaults enableThinking to true", async () => {
    const config = await getConfig();
    expect(config.enableThinking).toBe(true);
  });

  it("does not include gemini-2.0-flash in default model list", async () => {
    const config = await getConfig();
    expect(config.modelIdsToTry).not.toContain("gemini-2.0-flash");
  });

  it("does not include gemini-2.5-flash-preview-04-17 in default model list", async () => {
    const config = await getConfig();
    expect(config.modelIdsToTry).not.toContain(
      "gemini-2.5-flash-preview-04-17"
    );
  });

  it("includes primary model in thinkingModelIds", async () => {
    // gemini-3.5-flash should be in thinkingModelIds
    // (supportsThinking returns true for gemini-3.x)
    const config = await getConfig();
    expect(config.thinkingModelIds).toContain("gemini-3.5-flash");
  });

  it("includes fallback model in thinkingModelIds when it supports thinking", async () => {
    // gemini-3.1-flash-lite also starts with gemini-3, so it supports thinking
    const config = await getConfig();
    expect(config.thinkingModelIds).toContain("gemini-3.1-flash-lite");
  });

  it("includes both primary and fallback when both support thinking", async () => {
    const config = await getConfig();
    expect(config.thinkingModelIds).toEqual([
      "gemini-3.5-flash",
      "gemini-3.1-flash-lite",
    ]);
  });
});

describe("gemini-config env overrides", () => {
  let saved: Record<string, string | undefined>;

  beforeEach(() => {
    saved = saveEnv();
    clearEnv();
  });

  afterEach(() => {
    restoreEnv(saved);
  });

  it("honors GEMINI_ENABLE_THINKING=false", async () => {
    process.env.GEMINI_ENABLE_THINKING = "false";
    const config = await getConfig();
    expect(config.enableThinking).toBe(false);
  });

  it("honors GEMINI_PRIMARY_MODEL override", async () => {
    process.env.GEMINI_PRIMARY_MODEL = "gemini-2.0-flash";
    const config = await getConfig();
    expect(config.modelIdsToTry[0]).toBe("gemini-2.0-flash");
  });

  it("thinkingModelIds is empty when enableThinking is false", async () => {
    process.env.GEMINI_ENABLE_THINKING = "false";
    const config = await getConfig();
    expect(config.thinkingModelIds).toEqual([]);
  });

  it("thinkingModelIds is empty for non-thinking model", async () => {
    // Set models that don't support thinking
    process.env.GEMINI_PRIMARY_MODEL = "gemini-1.5-flash";
    process.env.GEMINI_FALLBACK_MODEL = "gemini-1.5-pro";
    const config = await getConfig();
    expect(config.thinkingModelIds).toEqual([]);
  });
});

describe("isGemini3Model", () => {
  it("returns true for gemini-3.5-flash", async () => {
    const mod = await import("@/lib/server/gemini-config");
    expect(mod.isGemini3Model("gemini-3.5-flash")).toBe(true);
  });

  it("returns true for gemini-3.1-flash-lite", async () => {
    const mod = await import("@/lib/server/gemini-config");
    expect(mod.isGemini3Model("gemini-3.1-flash-lite")).toBe(true);
  });

  it("returns false for gemini-2.5-flash", async () => {
    const mod = await import("@/lib/server/gemini-config");
    expect(mod.isGemini3Model("gemini-2.5-flash")).toBe(false);
  });

  it("returns false for gemini-1.5-flash", async () => {
    const mod = await import("@/lib/server/gemini-config");
    expect(mod.isGemini3Model("gemini-1.5-flash")).toBe(false);
  });
});

describe("supportsThinkingBudget", () => {
  it("returns false for gemini-3.5-flash", async () => {
    const mod = await import("@/lib/server/gemini-config");
    expect(mod.supportsThinkingBudget("gemini-3.5-flash")).toBe(false);
  });

  it("returns false for gemini-3.1-flash-lite", async () => {
    const mod = await import("@/lib/server/gemini-config");
    expect(mod.supportsThinkingBudget("gemini-3.1-flash-lite")).toBe(false);
  });

  it("returns true for gemini-2.5-flash", async () => {
    const mod = await import("@/lib/server/gemini-config");
    expect(mod.supportsThinkingBudget("gemini-2.5-flash")).toBe(true);
  });

  it("returns true for gemini-2.5-pro", async () => {
    const mod = await import("@/lib/server/gemini-config");
    expect(mod.supportsThinkingBudget("gemini-2.5-pro")).toBe(true);
  });

  it("returns false for non-thinking models like gemini-1.5-flash", async () => {
    const mod = await import("@/lib/server/gemini-config");
    expect(mod.supportsThinkingBudget("gemini-1.5-flash")).toBe(false);
  });

  it("returns false for gemini-3-pro-preview (Gemini 3, no thinkingBudget)", async () => {
    const mod = await import("@/lib/server/gemini-config");
    expect(mod.supportsThinkingBudget("gemini-3-pro-preview")).toBe(false);
  });

  it("returns true for non-3-series models with thinking in the id", async () => {
    const mod = await import("@/lib/server/gemini-config");
    expect(mod.supportsThinkingBudget("gemini-1.5-flash-thinking-exp")).toBe(true);
  });
});
