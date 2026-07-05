import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// Set up mock before vi.mock using hoisted
const { mockGenerateContent } = vi.hoisted(() => ({
  mockGenerateContent: vi.fn(),
}));

// Mock @google/genai module before any imports
vi.mock("@google/genai", () => {
  // Use a class so it can be used as a constructor with 'new'
  class MockGoogleGenAI {
    models: { generateContent: typeof mockGenerateContent };

    constructor() {
      this.models = {
        generateContent: mockGenerateContent,
      };
    }
  }

  return {
    GoogleGenAI: MockGoogleGenAI,
  };
});

import {
  generateGeminiJson,
  GeminiApiError,
  toGeminiErrorResponse,
} from "@/lib/server/gemini";

// Env keys used by gemini config
const KEYS = [
  "GEMINI_API_KEY",
  "GEMINI_PRIMARY_MODEL",
  "GEMINI_FALLBACK_MODEL",
  "GEMINI_ENABLE_THINKING",
] as const;

function setEnv(key: string, value: string | undefined) {
  (process.env as Record<string, string | undefined>)[key] = value;
}

function clearEnv() {
  for (const key of KEYS) {
    delete (process.env as Record<string, string | undefined>)[key];
  }
}

function saveEnv(): Record<string, string | undefined> {
  const saved: Record<string, string | undefined> = {};
  for (const key of KEYS) {
    saved[key] = process.env[key];
  }
  return saved;
}

function restoreEnv(saved: Record<string, string | undefined>) {
  for (const key of KEYS) {
    const val = saved[key];
    if (val === undefined) {
      delete (process.env as Record<string, string | undefined>)[key];
    } else {
      setEnv(key, val);
    }
  }
}

function makeValidResponse(text: string) {
  return { text, promptFeedback: undefined };
}

function makeBlockedResponse(blockReason: string) {
  return { text: "", promptFeedback: { blockReason } };
}

const defaultRequest = {
  route: "test-route",
  contents: [{ role: "user" as const, parts: [{ text: "hello" }] }],
  config: {},
  requireJsonArray: true,
};

describe("generateGeminiJson", () => {
  let saved: Record<string, string | undefined>;

  beforeEach(() => {
    saved = saveEnv();
    clearEnv();
    setEnv("GEMINI_API_KEY", "test-key");
    setEnv("GEMINI_PRIMARY_MODEL", "gemini-3.5-flash");
    setEnv("GEMINI_FALLBACK_MODEL", "gemini-3.1-flash-lite");
    vi.resetAllMocks();
  });

  afterEach(() => {
    restoreEnv(saved);
  });

  describe("success cases", () => {
    it("returns success when primary model responds with valid JSON array", async () => {
      mockGenerateContent.mockResolvedValue(
        makeValidResponse(
          JSON.stringify([
            { question: "Q1", choices: ["A", "B", "C", "D"], answer: 0 },
          ])
        )
      );

      const result = await generateGeminiJson<
        Array<{ question: string }>
      >({
        ...defaultRequest,
      });

      expect(result.modelId).toBe("gemini-3.5-flash");
      expect(result.fallbackUsed).toBe(false);
      expect(result.data).toHaveLength(1);
      expect(result.data[0].question).toBe("Q1");
    });

    it("returns success when primary model responds with valid JSON object", async () => {
      mockGenerateContent.mockResolvedValue(
        makeValidResponse(
          JSON.stringify({ keywords: ["ai", "ml"], summary: "test" })
        )
      );

      const result = await generateGeminiJson<{
        keywords: string[];
        summary: string;
      }>({
        ...defaultRequest,
        requireJsonArray: false,
        requireJsonObject: true,
      });

      expect(result.modelId).toBe("gemini-3.5-flash");
      expect(result.fallbackUsed).toBe(false);
      expect(result.data.keywords).toEqual(["ai", "ml"]);
    });

    it("handles JSON code block extraction", async () => {
      mockGenerateContent.mockResolvedValue(
        makeValidResponse(
          "Here is the result:\n```json\n[{\"question\":\"Q1\",\"choices\":[\"A\",\"B\",\"C\",\"D\"],\"answer\":0}]\n```"
        )
      );

      const result = await generateGeminiJson<
        Array<{ question: string }>
      >({
        ...defaultRequest,
      });

      expect(result.modelId).toBe("gemini-3.5-flash");
      expect(result.fallbackUsed).toBe(false);
      expect(result.data).toHaveLength(1);
      expect(result.data[0].question).toBe("Q1");
    });
  });

  describe("fallback behavior", () => {
    it("falls back when primary model returns invalid JSON", async () => {
      // Primary model: invalid JSON
      mockGenerateContent
        .mockResolvedValueOnce(makeValidResponse("not json at all"))
        // Fallback model: valid JSON
        .mockResolvedValueOnce(
          makeValidResponse(
            JSON.stringify([
              {
                question: "Q1",
                choices: ["A", "B", "C", "D"],
                answer: 0,
              },
            ])
          )
        );

      const result = await generateGeminiJson<
        Array<{ question: string }>
      >({
        ...defaultRequest,
      });

      expect(result.modelId).toBe("gemini-3.1-flash-lite");
      expect(result.fallbackUsed).toBe(true);
      expect(result.data).toHaveLength(1);
      expect(result.data[0].question).toBe("Q1");
    });

    it("falls back when primary model returns non-array for requireJsonArray", async () => {
      mockGenerateContent
        .mockResolvedValueOnce(
          makeValidResponse(JSON.stringify({ not: "array" }))
        )
        .mockResolvedValueOnce(
          makeValidResponse(
            JSON.stringify([
              {
                question: "Q1",
                choices: ["A", "B", "C", "D"],
                answer: 0,
              },
            ])
          )
        );

      const result = await generateGeminiJson<
        Array<{ question: string }>
      >({
        ...defaultRequest,
      });

      expect(result.modelId).toBe("gemini-3.1-flash-lite");
      expect(result.fallbackUsed).toBe(true);
    });

    it("falls back when primary model returns non-object for requireJsonObject", async () => {
      mockGenerateContent
        .mockResolvedValueOnce(
          makeValidResponse(JSON.stringify(["a", "b"]))
        )
        .mockResolvedValueOnce(
          makeValidResponse(
            JSON.stringify({ keywords: ["ai"], summary: "test" })
          )
        );

      const result = await generateGeminiJson<{
        keywords: string[];
        summary: string;
      }>({
        ...defaultRequest,
        requireJsonArray: false,
        requireJsonObject: true,
      });

      expect(result.modelId).toBe("gemini-3.1-flash-lite");
      expect(result.fallbackUsed).toBe(true);
      expect(result.data.keywords).toEqual(["ai"]);
    });

    it("falls back when primary model returns empty response", async () => {
      mockGenerateContent
        .mockResolvedValueOnce(makeValidResponse(""))
        .mockResolvedValueOnce(
          makeValidResponse(
            JSON.stringify([
              {
                question: "Q1",
                choices: ["A", "B", "C", "D"],
                answer: 0,
              },
            ])
          )
        );

      const result = await generateGeminiJson<
        Array<{ question: string }>
      >({
        ...defaultRequest,
      });

      expect(result.modelId).toBe("gemini-3.1-flash-lite");
      expect(result.fallbackUsed).toBe(true);
    });

    it("falls back when primary model throws API error", async () => {
      mockGenerateContent
        .mockRejectedValueOnce(new Error("429 Too Many Requests"))
        .mockResolvedValueOnce(
          makeValidResponse(
            JSON.stringify([
              {
                question: "Q1",
                choices: ["A", "B", "C", "D"],
                answer: 0,
              },
            ])
          )
        );

      const result = await generateGeminiJson<
        Array<{ question: string }>
      >({
        ...defaultRequest,
      });

      expect(result.modelId).toBe("gemini-3.1-flash-lite");
      expect(result.fallbackUsed).toBe(true);
      expect(result.data).toHaveLength(1);
    });

    it("throws 502 when both models fail with API errors", async () => {
      mockGenerateContent
        .mockRejectedValueOnce(new Error("Primary failed"))
        .mockRejectedValueOnce(new Error("Fallback also failed"));

      const promise = generateGeminiJson(defaultRequest);
      await expect(promise).rejects.toMatchObject({
        status: 502,
        code: "AI_PROVIDER_ERROR",
      });
    });

    it("throws 502 when both models return invalid JSON", async () => {
      mockGenerateContent
        .mockResolvedValueOnce(makeValidResponse("not json"))
        .mockResolvedValueOnce(makeValidResponse("also not json"));

      await expect(
        generateGeminiJson(defaultRequest)
      ).rejects.toMatchObject({
        status: 502,
        code: "AI_PROVIDER_ERROR",
      });
    });
  });

  describe("non-fallback errors", () => {
    it("throws 413 immediately for payload too large (no fallback attempt)", async () => {
      mockGenerateContent.mockRejectedValue(
        new Error("413 Payload Too Large")
      );

      const promise = generateGeminiJson(defaultRequest);
      await expect(promise).rejects.toMatchObject({
        status: 413,
        code: "AI_PAYLOAD_TOO_LARGE",
      });

      // Only primary should have been called (no fallback)
      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    });

    it("throws 413 for GeminiApiError with status 413", async () => {
      const error = new GeminiApiError(
        "Payload too large",
        413,
        "AI_PAYLOAD_TOO_LARGE"
      );
      mockGenerateContent.mockRejectedValue(error);

      await expect(
        generateGeminiJson(defaultRequest)
      ).rejects.toMatchObject({
        status: 413,
      });

      expect(mockGenerateContent).toHaveBeenCalledTimes(1);
    });

    it("throws 429 for rate limit after all models fail", async () => {
      mockGenerateContent
        .mockRejectedValueOnce(new Error("429 Too Many Requests"))
        .mockRejectedValueOnce(new Error("429 Also Rate Limited"));

      await expect(
        generateGeminiJson(defaultRequest)
      ).rejects.toMatchObject({
        status: 429,
        code: "AI_RATE_LIMITED",
      });
    });
  });

  describe("blocked responses", () => {
    it("throws BLOCKED when response is blocked", async () => {
      mockGenerateContent.mockResolvedValue(
        makeBlockedResponse("SAFETY")
      );

      await expect(
        generateGeminiJson(defaultRequest)
      ).rejects.toMatchObject({
        status: 400,
        code: "BLOCKED",
      });
    });
  });

  describe("API key validation", () => {
    it("throws GeminiApiError with status 503 when API key is missing", async () => {
      setEnv("GEMINI_API_KEY", "");

      await expect(
        generateGeminiJson(defaultRequest)
      ).rejects.toThrow(GeminiApiError);

      await expect(
        generateGeminiJson(defaultRequest)
      ).rejects.toMatchObject({
        status: 503,
        code: "GEMINI_API_KEY_MISSING",
      });
    });

    it("throws GeminiApiError when API key is whitespace only", async () => {
      setEnv("GEMINI_API_KEY", "   ");

      await expect(
        generateGeminiJson(defaultRequest)
      ).rejects.toMatchObject({
        status: 503,
        code: "GEMINI_API_KEY_MISSING",
      });
    });
  });

  describe("thinking config", () => {
    it("does not include thinkingConfig for Gemini 3 series (default model)", async () => {
      // Default models are gemini-3.5-flash (primary) and gemini-3.1-flash-lite (fallback)
      // Both are Gemini 3 series — no thinkingBudget should be sent
      mockGenerateContent.mockResolvedValue(
        makeValidResponse(
          JSON.stringify([
            {
              question: "Q1",
              choices: ["A", "B", "C", "D"],
              answer: 0,
            },
          ])
        )
      );

      await generateGeminiJson(defaultRequest);

      const callArgs = mockGenerateContent.mock.calls[0][0];
      expect(callArgs.model).toBe("gemini-3.5-flash");
      expect(callArgs.config.thinkingConfig).toBeUndefined();
    });

    it("does not include thinkingConfig for Gemini 3 fallback model", async () => {
      // Primary fails, fallback (gemini-3.1-flash-lite) is used
      // Both are Gemini 3 series — no thinkingBudget should be sent
      mockGenerateContent
        .mockResolvedValueOnce(makeValidResponse("not json"))
        .mockResolvedValueOnce(
          makeValidResponse(
            JSON.stringify([
              {
                question: "Q1",
                choices: ["A", "B", "C", "D"],
                answer: 0,
              },
            ])
          )
        );

      const result = await generateGeminiJson<
        Array<{ question: string }>
      >(defaultRequest);

      expect(result.modelId).toBe("gemini-3.1-flash-lite");

      // Both calls should have no thinkingConfig
      const primaryCall = mockGenerateContent.mock.calls[0][0];
      const fallbackCall = mockGenerateContent.mock.calls[1][0];
      expect(primaryCall.config.thinkingConfig).toBeUndefined();
      expect(fallbackCall.config.thinkingConfig).toBeUndefined();
    });

    it("includes thinkingConfig for Gemini 2.5 series when enableThinking is true", async () => {
      setEnv("GEMINI_PRIMARY_MODEL", "gemini-2.5-flash");
      setEnv("GEMINI_FALLBACK_MODEL", "gemini-2.0-flash");

      mockGenerateContent.mockResolvedValue(
        makeValidResponse(
          JSON.stringify([
            {
              question: "Q1",
              choices: ["A", "B", "C", "D"],
              answer: 0,
            },
          ])
        )
      );

      await generateGeminiJson(defaultRequest);

      const callArgs = mockGenerateContent.mock.calls[0][0];
      expect(callArgs.model).toBe("gemini-2.5-flash");
      expect(callArgs.config.thinkingConfig).toEqual({
        thinkingBudget: expect.any(Number),
      });
    });

    it("does not include thinkingConfig when enableThinking is false", async () => {
      setEnv("GEMINI_ENABLE_THINKING", "false");

      mockGenerateContent.mockResolvedValue(
        makeValidResponse(
          JSON.stringify([
            {
              question: "Q1",
              choices: ["A", "B", "C", "D"],
              answer: 0,
            },
          ])
        )
      );

      await generateGeminiJson(defaultRequest);

      const callArgs = mockGenerateContent.mock.calls[0][0];
      expect(callArgs.config.thinkingConfig).toBeUndefined();
    });

    it("does not include thinkingConfig for Gemini 2.5 when enableThinking is false", async () => {
      setEnv("GEMINI_PRIMARY_MODEL", "gemini-2.5-flash");
      setEnv("GEMINI_FALLBACK_MODEL", "gemini-2.0-flash");
      setEnv("GEMINI_ENABLE_THINKING", "false");

      mockGenerateContent.mockResolvedValue(
        makeValidResponse(
          JSON.stringify([
            {
              question: "Q1",
              choices: ["A", "B", "C", "D"],
              answer: 0,
            },
          ])
        )
      );

      await generateGeminiJson(defaultRequest);

      const callArgs = mockGenerateContent.mock.calls[0][0];
      expect(callArgs.model).toBe("gemini-2.5-flash");
      expect(callArgs.config.thinkingConfig).toBeUndefined();
    });
  });
});

describe("toGeminiErrorResponse", () => {
  it("marks GEMINI_API_KEY_MISSING as non-retryable", () => {
    const { body, status } = toGeminiErrorResponse(
      new GeminiApiError(
        "Gemini APIキーが設定されていません。",
        500,
        "GEMINI_API_KEY_MISSING"
      )
    );

    expect(status).toBe(500);
    expect(body.error.code).toBe("GEMINI_API_KEY_MISSING");
    expect(body.error.retryable).toBe(false);
  });

  it("marks AI_PERMISSION_DENIED as non-retryable", () => {
    const { body } = toGeminiErrorResponse(
      new GeminiApiError(
        "Gemini APIの権限がありません。",
        503,
        "AI_PERMISSION_DENIED"
      )
    );

    expect(body.error.retryable).toBe(false);
  });

  it("marks AI_AUTHENTICATION_ERROR as non-retryable", () => {
    const { body } = toGeminiErrorResponse(
      new GeminiApiError(
        "Gemini APIの認証に失敗しました。",
        401,
        "AI_AUTHENTICATION_ERROR"
      )
    );

    expect(body.error.retryable).toBe(false);
  });

  it("marks AI_PAYLOAD_TOO_LARGE as non-retryable", () => {
    const { body } = toGeminiErrorResponse(
      new GeminiApiError(
        "ペイロードが大きすぎます。",
        413,
        "AI_PAYLOAD_TOO_LARGE"
      )
    );

    expect(body.error.retryable).toBe(false);
  });

  it("marks AI_RATE_LIMITED as retryable", () => {
    const { body } = toGeminiErrorResponse(
      new GeminiApiError(
        "Gemini APIのレート制限またはquotaに達しました。",
        429,
        "AI_RATE_LIMITED"
      )
    );

    expect(body.error.retryable).toBe(true);
  });

  it("marks AI_PROVIDER_ERROR as retryable", () => {
    const { body } = toGeminiErrorResponse(
      new GeminiApiError(
        "AIモデルとの通信に失敗しました。",
        502,
        "AI_PROVIDER_ERROR"
      )
    );

    expect(body.error.retryable).toBe(true);
  });

  it("marks INTERNAL_ERROR as retryable", () => {
    const { body } = toGeminiErrorResponse(
      new GeminiApiError(
        "Internal server error",
        500,
        "INTERNAL_ERROR"
      )
    );

    expect(body.error.retryable).toBe(true);
  });

  it("marks non-GeminiApiError as retryable", () => {
    const { body } = toGeminiErrorResponse(new Error("Network error"));

    expect(body.error.retryable).toBe(true);
    expect(body.error.code).toBe("AI_PROVIDER_ERROR");
    expect(body.error.status).toBe(502);
  });
});
