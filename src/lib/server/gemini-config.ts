const DEFAULT_PRIMARY_MODEL = "gemini-3.5-flash";
const DEFAULT_FALLBACK_MODEL = "gemini-3.1-flash-lite";
const DEFAULT_THINKING_BUDGET = 24576;

export interface GeminiModelConfig {
  modelIdsToTry: string[];
  enableThinking: boolean;
  thinkingBudget: number;
  thinkingModelIds: string[];
}

function readOptionalEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

function parseBooleanEnv(
  value: string | undefined,
  defaultValue: boolean,
): boolean {
  if (value === undefined) {
    return defaultValue;
  }

  const normalized = value.trim().toLowerCase();

  if (["true", "1", "yes", "on"].includes(normalized)) {
    return true;
  }

  if (["false", "0", "no", "off"].includes(normalized)) {
    return false;
  }

  return defaultValue;
}

function parsePositiveIntegerEnv(
  value: string | undefined,
  defaultValue: number,
): number {
  if (value === undefined) {
    return defaultValue;
  }

  const normalized = value.trim();

  if (!/^\d+$/.test(normalized)) {
    return defaultValue;
  }

  const parsed = Number(normalized);

  if (!Number.isSafeInteger(parsed)) {
    return defaultValue;
  }

  return parsed;
}

function supportsThinking(modelId: string): boolean {
  const normalized = modelId.toLowerCase();
  return (
    normalized.startsWith("gemini-3") ||
    normalized.startsWith("gemini-2.5") ||
    normalized.includes("thinking")
  );
}

/**
 * Returns true if the model is a Gemini 3 series model.
 * Gemini 3 series uses the model's default thinking behavior and
 * should not receive an explicit `thinkingBudget`.
 */
export function isGemini3Model(modelId: string): boolean {
  return modelId.toLowerCase().startsWith("gemini-3");
}

/**
 * Returns true if the model supports an explicit `thinkingBudget` config.
 * Gemini 3 series does NOT support `thinkingBudget` — it uses the model's
 * default thinking behavior instead. Only Gemini 2.5 series and models
 * with "thinking" in their ID (excluding Gemini 3) should receive it.
 */
export function supportsThinkingBudget(modelId: string): boolean {
  const normalized = modelId.toLowerCase();

  if (isGemini3Model(normalized)) {
    return false;
  }

  return normalized.startsWith("gemini-2.5") || normalized.includes("thinking");
}

export function getGeminiModelConfig(): GeminiModelConfig {
  const primaryModel =
    readOptionalEnv("GEMINI_PRIMARY_MODEL") ?? DEFAULT_PRIMARY_MODEL;
  const fallbackModel =
    readOptionalEnv("GEMINI_FALLBACK_MODEL") ?? DEFAULT_FALLBACK_MODEL;
  const enableThinking = parseBooleanEnv(
    process.env.GEMINI_ENABLE_THINKING,
    true,
  );
  const rawThinkingBudget = parsePositiveIntegerEnv(
    process.env.GEMINI_THINKING_BUDGET,
    DEFAULT_THINKING_BUDGET,
  );
  const thinkingBudget =
    rawThinkingBudget < 1024 ? DEFAULT_THINKING_BUDGET : rawThinkingBudget;

  const modelIdsToTry = Array.from(
    new Set([primaryModel, fallbackModel].filter(Boolean)),
  );
  const thinkingModelIds =
    enableThinking ? modelIdsToTry.filter((id) => supportsThinking(id)) : [];

  return {
    modelIdsToTry,
    enableThinking,
    thinkingBudget,
    thinkingModelIds,
  };
}
