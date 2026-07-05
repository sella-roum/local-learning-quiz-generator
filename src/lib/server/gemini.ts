import {
  GoogleGenAI,
  type Content,
  type GenerateContentConfig,
  type GenerateContentResponse,
} from "@google/genai";
import { getGeminiModelConfig, supportsThinkingBudget } from "@/lib/server/gemini-config";
import { debugLog, serverErrorLog } from "@/lib/server/safe-logger";

export interface GeminiJsonRequest {
  route: string;
  contents: Content[];
  config: GenerateContentConfig;
  requireJsonArray?: boolean;
  requireJsonObject?: boolean;
}

export interface GeminiJsonResult<T> {
  response: GenerateContentResponse;
  text: string;
  data: T;
  modelId: string;
  fallbackUsed: boolean;
}

export class GeminiApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
    public readonly details?: string
  ) {
    super(message);
    this.name = "GeminiApiError";
  }
}

/**
 * Returns the HTTP status code from a Google GenAI SDK error, or undefined.
 */
function getSdkErrorStatus(error: unknown): number | undefined {
  if (error instanceof GeminiApiError) return error.status;
  if (typeof (error as Record<string, unknown> | null)?.status === "number") {
    return (error as Record<string, number>).status;
  }
  return undefined;
}

/**
 * Returns true if the error should NOT trigger a fallback attempt.
 * Auth errors (401/403) and payload-too-large (413) are not fallback-eligible.
 */
function isNonFallbackError(error: unknown): boolean {
  const status = getSdkErrorStatus(error);
  if (status === 401 || status === 403 || status === 413) return true;

  // Fall back to message-based detection for 413 (payload too large)
  const message =
    error instanceof Error ? error.message : String(error ?? "");
  const lower = message.toLowerCase();
  if (
    lower.includes("413") ||
    lower.includes("payload too large") ||
    lower.includes("request entity too large") ||
    lower.includes("max payload")
  ) {
    return true;
  }
  return false;
}

function parseGeminiJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    const jsonBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (jsonBlockMatch?.[1]) {
      return JSON.parse(jsonBlockMatch[1]);
    }
    throw new Error("Gemini response is not valid JSON");
  }
}

export async function generateGeminiJson<T>(
  request: GeminiJsonRequest
): Promise<GeminiJsonResult<T>> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiApiError(
      "Gemini APIキーが設定されていません。",
      503,
      "GEMINI_API_KEY_MISSING"
    );
  }

  const ai = new GoogleGenAI({ apiKey });

  const { modelIdsToTry, enableThinking, thinkingBudget, thinkingModelIds } =
    getGeminiModelConfig();

  let geminiResponse: GenerateContentResponse | null = null;
  let parsedData: unknown = null;
  let lastError: unknown = null;
  let usedModelId = "";
  let fallbackOccurred = false;

  for (let attemptIndex = 0; attemptIndex < modelIdsToTry.length; attemptIndex++) {
    const modelId = modelIdsToTry[attemptIndex];
    const isFallbackAttempt = attemptIndex > 0;

    usedModelId = modelId;
    try {
      const generationConfig: GenerateContentConfig = {
        ...request.config,
      };
      if (enableThinking && thinkingModelIds.includes(modelId) && supportsThinkingBudget(modelId)) {
        generationConfig.thinkingConfig = { thinkingBudget };
      }

      const currentResponse = await ai.models.generateContent({
        model: modelId,
        contents: request.contents,
        config: generationConfig,
      });

      const resultText = currentResponse.text;
      debugLog(`モデル ${modelId} からの応答`, {
        responseLength: resultText?.length ?? 0,
      });

      if (resultText) {
        let parsed: unknown;
        try {
          parsed = parseGeminiJson(resultText);
        } catch {
          // JSON parse failure — try fallback if this is the primary model
          if (!isFallbackAttempt && attemptIndex + 1 < modelIdsToTry.length) {
            fallbackOccurred = true;
            lastError = new Error(`モデル ${modelId} の応答JSONパースに失敗しました。`);
            continue;
          }
          throw new GeminiApiError(
            `AIからの応答形式が不正です (JSONパース失敗)。`,
            502,
            "AI_PROVIDER_ERROR"
          );
        }

        if (request.requireJsonArray && !Array.isArray(parsed)) {
          if (!isFallbackAttempt && attemptIndex + 1 < modelIdsToTry.length) {
            fallbackOccurred = true;
            lastError = new Error(`モデル ${modelId} の応答が配列形式ではありません。`);
            continue;
          }
          throw new GeminiApiError(
            `AIからの応答形式が不正です (配列が必要)。`,
            502,
            "AI_PROVIDER_ERROR"
          );
        }

        if (request.requireJsonObject && (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))) {
          if (!isFallbackAttempt && attemptIndex + 1 < modelIdsToTry.length) {
            fallbackOccurred = true;
            lastError = new Error(`モデル ${modelId} の応答がオブジェクト形式ではありません。`);
            continue;
          }
          throw new GeminiApiError(
            `AIからの応答形式が不正です (オブジェクトが必要)。`,
            502,
            "AI_PROVIDER_ERROR"
          );
        }

        geminiResponse = currentResponse;
        parsedData = parsed;
        break;
      } else {
        if (currentResponse.promptFeedback?.blockReason) {
          geminiResponse = currentResponse;
          break;
        }
        if (!isFallbackAttempt && attemptIndex + 1 < modelIdsToTry.length) {
          fallbackOccurred = true;
          lastError = new Error(
            `モデル ${modelId} から有効なコンテンツが得られませんでした。`
          );
          continue;
        }
        lastError = new Error(
          `モデル ${modelId} から有効なコンテンツが得られませんでした。`
        );
      }
    } catch (apiError) {
      // Check for auth/access errors from the SDK before fallback
      const sdkStatus = getSdkErrorStatus(apiError);
      if (sdkStatus === 401) {
        throw new GeminiApiError(
          "Gemini APIの認証に失敗しました。APIキーが正しいか確認してください。",
          401,
          "AI_AUTHENTICATION_ERROR"
        );
      }
      if (sdkStatus === 403) {
        throw new GeminiApiError(
          "Gemini APIへのアクセスが拒否されました。サブスクリプションの状態を確認してください。",
          503,
          "AI_PERMISSION_DENIED"
        );
      }

      // Check if this error should NOT trigger fallback
      if (isNonFallbackError(apiError)) {
        // Re-throw non-fallback errors immediately
        if (apiError instanceof GeminiApiError) {
          throw apiError;
        }
        throw new GeminiApiError(
          `ペイロードが大きすぎます。`,
          413,
          "AI_PAYLOAD_TOO_LARGE"
        );
      }

      lastError = apiError;

      // For quota/rate limit/5xx/network errors — try fallback
      if (!isFallbackAttempt && attemptIndex + 1 < modelIdsToTry.length) {
        fallbackOccurred = true;
        serverErrorLog(`モデル ${modelId} での${request.route}API呼び出しエラー、fallbackを試行します`, {
          modelId,
          errorName: apiError instanceof Error ? apiError.name : "UnknownError",
          route: request.route,
        });
        continue;
      }

      // Fallback also failed — determine error classification
      serverErrorLog(`モデル ${modelId} での${request.route}API呼び出しエラー`, {
        modelId,
        errorName: apiError instanceof Error ? apiError.name : "UnknownError",
        route: request.route,
      });
    }
  }

  if (!geminiResponse || !geminiResponse.text) {
    const blockReason = geminiResponse?.promptFeedback?.blockReason;
    if (blockReason) {
      throw new GeminiApiError(
        `リクエストがブロックされました: ${blockReason}`,
        400,
        "BLOCKED"
      );
    }

    // Determine the correct error code based on lastError
    if (lastError) {
      const lastErrorObj =
        lastError instanceof Error ? lastError : new Error(String(lastError));
      const message = lastErrorObj.message.toLowerCase();
      const lastStatus = getSdkErrorStatus(lastError);

      // Check for auth errors from lastError
      if (lastStatus === 401) {
        throw new GeminiApiError(
          "Gemini APIの認証に失敗しました。APIキーが正しいか確認してください。",
          401,
          "AI_AUTHENTICATION_ERROR"
        );
      }
      if (lastStatus === 403) {
        throw new GeminiApiError(
          "Gemini APIへのアクセスが拒否されました。サブスクリプションの状態を確認してください。",
          503,
          "AI_PERMISSION_DENIED"
        );
      }

      // Check for quota / rate limit
      if (
        message.includes("429") ||
        message.includes("quota") ||
        message.includes("rate limit") ||
        message.includes("resource exhausted") ||
        message.includes("too many requests")
      ) {
        throw new GeminiApiError(
          "Gemini APIのレート制限またはquotaに達しました。時間をおいて再試行してください。",
          429,
          "AI_RATE_LIMITED"
        );
      }

      // Check for payload too large
      if (
        message.includes("413") ||
        message.includes("payload too large") ||
        message.includes("request entity too large")
      ) {
        throw new GeminiApiError(
          "ペイロードが大きすぎます。ファイルサイズを減らしてください。",
          413,
          "AI_PAYLOAD_TOO_LARGE"
        );
      }
    }

    throw new GeminiApiError(
      "AIモデルとの通信に失敗しました。",
      502,
      "AI_PROVIDER_ERROR"
    );
  }

  if (parsedData === null) {
    throw new GeminiApiError(
      "AIからの応答形式が不正です (JSONパース失敗)。",
      502,
      "AI_PROVIDER_ERROR"
    );
  }

  const data = parsedData as T;

  return {
    response: geminiResponse,
    text: geminiResponse.text,
    data,
    modelId: usedModelId,
    fallbackUsed: fallbackOccurred,
  };
}

export function toGeminiErrorResponse(error: unknown): {
  body: { error: { message: string; code: string; status: number; retryable?: boolean } };
  status: number;
} {
  if (error instanceof GeminiApiError) {
    const nonRetryableCodes = new Set([
      "GEMINI_API_KEY_MISSING",
      "AI_PERMISSION_DENIED",
      "AI_AUTHENTICATION_ERROR",
      "CONFIGURATION_REQUIRED",
      "UNAUTHORIZED",
      "VALIDATION_ERROR",
      "AI_PAYLOAD_TOO_LARGE",
      "BLOCKED",
    ]);

    const retryable =
      !nonRetryableCodes.has(error.code ?? "") &&
      (error.status === 429 || error.status >= 500);
    return {
      body: {
        error: {
          message: error.message,
          code: error.code ?? "AI_PROVIDER_ERROR",
          status: error.status,
          retryable,
        },
      },
      status: error.status,
    };
  }

  return {
    body: {
      error: {
        message: "AIモデルとの通信に失敗しました。",
        code: "AI_PROVIDER_ERROR",
        status: 502,
        retryable: true,
      },
    },
    status: 502,
  };
}
