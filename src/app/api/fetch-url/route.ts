import { NextResponse } from "next/server";
import { serverErrorLog, debugLog } from "@/lib/server/safe-logger";
import { verifyAppAccessToken } from "@/lib/server/app-access-token";
import { GeminiApiError, toGeminiErrorResponse } from "@/lib/server/gemini";
import {
  validateTargetUrl,
  buildJinaReaderUrl,
  UrlValidationError,
} from "@/lib/server/url-fetch";
import { AI_INPUT_LIMITS, assertTextWithinLimit } from "@/lib/limits";

export const runtime = "nodejs";

const FETCH_TIMEOUT_MS = 10_000;

class UrlFetchError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string
  ) {
    super(message);
    this.name = "UrlFetchError";
  }
}

function toUrlFetchErrorResponse(error: UrlFetchError) {
  return NextResponse.json(
    { error: error.message, code: error.code },
    { status: error.status }
  );
}

const ALLOWED_METHODS = ["POST"];

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      Allow: ALLOWED_METHODS.join(", "),
    },
  });
}

export async function POST(request: Request) {
  try {
    verifyAppAccessToken(request);

    let body: { url?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "リクエストボディが不正です。", code: "INVALID_REQUEST_BODY" },
        { status: 400 }
      );
    }

    const rawUrl = body.url;
    if (typeof rawUrl !== "string" || rawUrl.trim() === "") {
      return NextResponse.json(
        { error: "URLが指定されていません。", code: "URL_VALIDATION_ERROR" },
        { status: 400 }
      );
    }

    let validatedTargetUrl: string;
    try {
      validatedTargetUrl = validateTargetUrl(rawUrl);
    } catch (error) {
      if (error instanceof UrlValidationError) {
        return NextResponse.json(
          { error: error.message, code: "URL_VALIDATION_ERROR" },
          { status: 400 }
        );
      }
      throw error;
    }

    const jinaUrl = buildJinaReaderUrl(validatedTargetUrl);

    debugLog("fetching URL via Jina Reader", {
      targetUrl: validatedTargetUrl,
    });

    let content: string;
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

      const response = await fetch(jinaUrl, {
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        serverErrorLog("Jina Reader returned non-2xx status", {
          statusCode: response.status,
        });
        throw new UrlFetchError(
          "URL本文の取得に失敗しました。時間をおいて再試行するか、別のURLを指定してください。",
          502,
          "URL_FETCH_FAILED"
        );
      }

      content = await response.text();
    } catch (error) {
      if (error instanceof UrlFetchError) {
        throw error;
      }
      if (
        error instanceof DOMException &&
        (error.name === "AbortError" || error.name === "TimeoutError")
      ) {
        throw new UrlFetchError(
          "URL本文の取得がタイムアウトしました。時間をおいて再試行するか、別のURLを指定してください。",
          504,
          "URL_FETCH_TIMEOUT"
        );
      }
      serverErrorLog("Jina Reader fetch failed with unexpected error", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      throw new UrlFetchError(
        "URL本文の取得に失敗しました。",
        502,
        "URL_FETCH_FAILED"
      );
    }

    if (!content || content.trim() === "") {
      throw new UrlFetchError(
        "URL本文が空でした。別のURLを指定してください。",
        502,
        "URL_FETCH_EMPTY"
      );
    }

    try {
      assertTextWithinLimit(
        content,
        AI_INPUT_LIMITS.maxUrlTextChars,
        "URL取得本文"
      );
    } catch {
      throw new UrlFetchError(
        `URL本文が長すぎます。${AI_INPUT_LIMITS.maxUrlTextChars.toLocaleString()}文字以内のURLを指定してください。`,
        413,
        "URL_CONTENT_TOO_LARGE"
      );
    }

    debugLog("URL content fetched successfully", {
      contentLength: content.length,
    });

    return NextResponse.json({
      content,
      normalizedUrl: validatedTargetUrl,
    });
  } catch (error) {
    if (error instanceof UrlFetchError) {
      return toUrlFetchErrorResponse(error);
    }

    if (error instanceof GeminiApiError) {
      const { body, status } = toGeminiErrorResponse(error);
      return NextResponse.json(body, { status });
    }

    serverErrorLog("URL fetch API route unexpected error", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json(
      {
        error: "サーバー内部で予期せぬエラーが発生しました。",
        code: "INTERNAL_ERROR",
      },
      { status: 500 }
    );
  }
}
