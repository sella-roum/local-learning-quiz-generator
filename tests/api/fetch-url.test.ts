import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const MockGeminiApiError = vi.hoisted(
  () =>
    class MockGeminiApiError extends Error {
      status: number;
      code?: string;
      constructor(message: string, status: number, code?: string) {
        super(message);
        this.name = "GeminiApiError";
        this.status = status;
        this.code = code;
      }
    }
);

const mockVerifyAppAccessToken = vi.hoisted(() => vi.fn());
const mockValidateTargetUrl = vi.hoisted(() => vi.fn());
const mockBuildJinaReaderUrl = vi.hoisted(() => vi.fn());
const mockServerErrorLog = vi.hoisted(() => vi.fn());
const mockDebugLog = vi.hoisted(() => vi.fn());
const mockToGeminiErrorResponse = vi.hoisted(() =>
  vi.fn((error: InstanceType<typeof MockGeminiApiError>) => ({
    body: { error: error.message, code: error.code },
    status: error.status,
  }))
);
const MockUrlValidationError = vi.hoisted(
  () =>
    class MockUrlValidationError extends Error {
      code = "URL_VALIDATION_ERROR";
      constructor(message: string) {
        super(message);
        this.name = "UrlValidationError";
      }
    }
);

const mockJson = vi.hoisted(() => vi.fn());

vi.mock("next/server", () => ({
  NextResponse: {
    json: (...args: unknown[]) => {
      mockJson(...args);
      const [body, init] = args as [Record<string, unknown>, { status?: number }];
      return {
        body,
        status: init?.status ?? 200,
        headers: new Headers(),
        json: () => Promise.resolve(body),
      };
    },
  },
}));

vi.mock("@/lib/server/app-access-token", () => ({
  verifyAppAccessToken: (...args: unknown[]) =>
    mockVerifyAppAccessToken(...args),
}));

vi.mock("@/lib/server/url-fetch", () => ({
  validateTargetUrl: (...args: unknown[]) => mockValidateTargetUrl(...args),
  buildJinaReaderUrl: (...args: unknown[]) => mockBuildJinaReaderUrl(...args),
  UrlValidationError: MockUrlValidationError,
}));

vi.mock("@/lib/server/gemini", () => ({
  GeminiApiError: MockGeminiApiError,
  toGeminiErrorResponse: (...args: Parameters<typeof mockToGeminiErrorResponse>) =>
    mockToGeminiErrorResponse(...args),
}));

vi.mock("@/lib/server/safe-logger", () => ({
  serverErrorLog: (...args: unknown[]) => mockServerErrorLog(...args),
  debugLog: (...args: unknown[]) => mockDebugLog(...args),
}));

vi.mock("@/lib/limits", () => ({
  AI_INPUT_LIMITS: { maxUrlTextChars: 100_000 },
}));

import { POST } from "@/app/api/fetch-url/route";

function createRequest(payload: unknown): Request {
  return new Request("http://localhost:3000/api/fetch-url", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
}

/** Helper to create a ReadableStream from a string for mocking Response.body */
function stringToStream(text: string): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(text));
      controller.close();
    },
  });
}

describe("/api/fetch-url", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockVerifyAppAccessToken.mockReturnValue(undefined);
    mockValidateTargetUrl.mockImplementation((url: string) => {
      if (
        url === "https://example.com" ||
        url === "http://example.com"
      ) {
        return url + "/";
      }
      throw new MockUrlValidationError("Invalid URL");
    });
    mockBuildJinaReaderUrl.mockImplementation(
      (url: string) => `https://r.jina.ai/${encodeURIComponent(url)}`
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // === 正常系 ===
  it("returns 200 with content and normalizedUrl on success", async () => {
    mockValidateTargetUrl.mockReturnValue("https://example.com/");
    mockBuildJinaReaderUrl.mockReturnValue(
      "https://r.jina.ai/https%3A%2F%2Fexample.com"
    );
    const mockFetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("Hello, World!", { status: 200 })
    );

    const response = await POST(
      createRequest({ url: "https://example.com" })
    );
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data).toEqual({
      content: "Hello, World!",
      normalizedUrl: "https://example.com/",
    });

    mockFetch.mockRestore();
  });

  // === URL validation errors ===
  it("returns 400 URL_VALIDATION_ERROR for invalid URL", async () => {
    mockValidateTargetUrl.mockImplementation(() => {
      throw new MockUrlValidationError("Invalid URL");
    });

    const response = await POST(
      createRequest({ url: "ftp://example.com" })
    );

    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.code).toBe("URL_VALIDATION_ERROR");
  });

  it("returns 400 URL_VALIDATION_ERROR for missing url field", async () => {
    const response = await POST(createRequest({}));

    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.code).toBe("URL_VALIDATION_ERROR");
  });

  it("returns 400 URL_VALIDATION_ERROR for empty url string", async () => {
    const response = await POST(createRequest({ url: "" }));

    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.code).toBe("URL_VALIDATION_ERROR");
  });

  // === Jina Reader errors ===
  it("returns 502 URL_FETCH_FAILED when Jina Reader returns non-2xx", async () => {
    mockValidateTargetUrl.mockReturnValue("https://example.com/");
    mockBuildJinaReaderUrl.mockReturnValue(
      "https://r.jina.ai/https%3A%2F%2Fexample.com"
    );
    const mockFetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("", { status: 503 })
    );

    const response = await POST(
      createRequest({ url: "https://example.com" })
    );

    expect(response.status).toBe(502);
    const data = await response.json();
    expect(data.code).toBe("URL_FETCH_FAILED");

    mockFetch.mockRestore();
  });

  it("returns 502 URL_FETCH_EMPTY when content is empty", async () => {
    mockValidateTargetUrl.mockReturnValue("https://example.com/");
    mockBuildJinaReaderUrl.mockReturnValue(
      "https://r.jina.ai/https%3A%2F%2Fexample.com"
    );
    const mockFetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("", { status: 200 })
    );

    const response = await POST(
      createRequest({ url: "https://example.com" })
    );

    expect(response.status).toBe(502);
    const data = await response.json();
    expect(data.code).toBe("URL_FETCH_EMPTY");

    mockFetch.mockRestore();
  });

  it("returns 413 URL_CONTENT_TOO_LARGE when content exceeds limit (response.text fallback)", async () => {
    mockValidateTargetUrl.mockReturnValue("https://example.com/");
    mockBuildJinaReaderUrl.mockReturnValue(
      "https://r.jina.ai/https%3A%2F%2Fexample.com"
    );
    // Response without body (triggers response.text() fallback)
    const largeContent = "x".repeat(100_001);
    const mockFetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(largeContent, { status: 200 })
    );

    const response = await POST(
      createRequest({ url: "https://example.com" })
    );

    expect(response.status).toBe(413);
    const data = await response.json();
    expect(data.code).toBe("URL_CONTENT_TOO_LARGE");

    mockFetch.mockRestore();
  });

  it("returns 413 URL_CONTENT_TOO_LARGE when stream content exceeds limit (early abort)", async () => {
    mockValidateTargetUrl.mockReturnValue("https://example.com/");
    mockBuildJinaReaderUrl.mockReturnValue(
      "https://r.jina.ai/https%3A%2F%2Fexample.com"
    );
    // Response with body stream (triggers stream-based reading)
    const largeContent = "x".repeat(100_001);
    const stream = stringToStream(largeContent);
    const mockFetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(stream, { status: 200 })
    );

    const response = await POST(
      createRequest({ url: "https://example.com" })
    );

    expect(response.status).toBe(413);
    const data = await response.json();
    expect(data.code).toBe("URL_CONTENT_TOO_LARGE");

    mockFetch.mockRestore();
  });

  it("returns 504 URL_FETCH_TIMEOUT on fetch timeout", async () => {
    mockValidateTargetUrl.mockReturnValue("https://example.com/");
    mockBuildJinaReaderUrl.mockReturnValue(
      "https://r.jina.ai/https%3A%2F%2Fexample.com"
    );
    const abortError = new DOMException(
      "The operation was aborted",
      "AbortError"
    );
    const mockFetch = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(abortError);

    const response = await POST(
      createRequest({ url: "https://example.com" })
    );

    expect(response.status).toBe(504);
    const data = await response.json();
    expect(data.code).toBe("URL_FETCH_TIMEOUT");

    mockFetch.mockRestore();
  });

  // === Token errors ===
  it("returns 401 UNAUTHORIZED when token is invalid", async () => {
    mockVerifyAppAccessToken.mockImplementation(() => {
      throw new MockGeminiApiError(
        "認証トークンが無効です。",
        401,
        "UNAUTHORIZED"
      );
    });

    const response = await POST(
      createRequest({ url: "https://example.com" })
    );

    expect(response.status).toBe(401);
    const data = await response.json();
    expect(data.code).toBe("UNAUTHORIZED");
  });

  it("returns 503 CONFIGURATION_REQUIRED when APP_ACCESS_TOKEN not set in production", async () => {
    mockVerifyAppAccessToken.mockImplementation(() => {
      throw new MockGeminiApiError(
        "サーバー側のAPP_ACCESS_TOKENが未設定です。",
        503,
        "CONFIGURATION_REQUIRED"
      );
    });

    const response = await POST(
      createRequest({ url: "https://example.com" })
    );

    expect(response.status).toBe(503);
    const data = await response.json();
    expect(data.code).toBe("CONFIGURATION_REQUIRED");
  });

  // === Timer cleanup: clearTimeout called on success, timeout, and error ===
  it("clears timeout timer on successful fetch", async () => {
    mockValidateTargetUrl.mockReturnValue("https://example.com/");
    mockBuildJinaReaderUrl.mockReturnValue(
      "https://r.jina.ai/https%3A%2F%2Fexample.com"
    );
    const mockFetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("OK", { status: 200 })
    );
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    await POST(createRequest({ url: "https://example.com" }));

    expect(clearTimeoutSpy).toHaveBeenCalled();

    clearTimeoutSpy.mockRestore();
    mockFetch.mockRestore();
  });

  it("clears timeout timer on fetch timeout", async () => {
    mockValidateTargetUrl.mockReturnValue("https://example.com/");
    mockBuildJinaReaderUrl.mockReturnValue(
      "https://r.jina.ai/https%3A%2F%2Fexample.com"
    );
    const abortError = new DOMException(
      "The operation was aborted",
      "AbortError"
    );
    const mockFetch = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(abortError);
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    await POST(createRequest({ url: "https://example.com" }));

    expect(clearTimeoutSpy).toHaveBeenCalled();

    clearTimeoutSpy.mockRestore();
    mockFetch.mockRestore();
  });

  it("clears timeout timer on fetch network error", async () => {
    mockValidateTargetUrl.mockReturnValue("https://example.com/");
    mockBuildJinaReaderUrl.mockReturnValue(
      "https://r.jina.ai/https%3A%2F%2Fexample.com"
    );
    const mockFetch = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Network error"));
    const clearTimeoutSpy = vi.spyOn(globalThis, "clearTimeout");

    await POST(createRequest({ url: "https://example.com" }));

    expect(clearTimeoutSpy).toHaveBeenCalled();

    clearTimeoutSpy.mockRestore();
    mockFetch.mockRestore();
  });

  // === Error code preservation ===
  it("preserves URL_CONTENT_TOO_LARGE error code", async () => {
    mockValidateTargetUrl.mockReturnValue("https://example.com/");
    mockBuildJinaReaderUrl.mockReturnValue(
      "https://r.jina.ai/https%3A%2F%2Fexample.com"
    );
    const largeContent = "x".repeat(100_001);
    const mockFetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(largeContent, { status: 200 })
    );

    const response = await POST(
      createRequest({ url: "https://example.com" })
    );
    const data = await response.json();

    expect(data.code).toBe("URL_CONTENT_TOO_LARGE");

    mockFetch.mockRestore();
  });

  it("preserves URL_FETCH_EMPTY error code", async () => {
    mockValidateTargetUrl.mockReturnValue("https://example.com/");
    mockBuildJinaReaderUrl.mockReturnValue(
      "https://r.jina.ai/https%3A%2F%2Fexample.com"
    );
    const mockFetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("", { status: 200 })
    );

    const response = await POST(
      createRequest({ url: "https://example.com" })
    );
    const data = await response.json();

    expect(data.code).toBe("URL_FETCH_EMPTY");

    mockFetch.mockRestore();
  });
});
