import { GeminiApiError } from "@/lib/server/gemini";

const HEADER_NAME = "x-app-access-token";

/**
 * Checks whether APP_ACCESS_TOKEN is configured (non-empty after trim).
 */
export function isAppAccessTokenConfigured(): boolean {
  const token = process.env.APP_ACCESS_TOKEN?.trim();
  return !!token;
}

/**
 * Verifies the X-App-Access-Token header value against APP_ACCESS_TOKEN.
 * Throws GeminiApiError if the token is missing or invalid.
 *
 * - If APP_ACCESS_TOKEN is empty (unset): allow in development, reject in production.
 * - If APP_ACCESS_TOKEN is set: compare trimmed values.
 */
export function verifyAppAccessToken(request: Request): void {
  const configuredToken = process.env.APP_ACCESS_TOKEN?.trim() ?? "";

  if (!configuredToken) {
    // No token configured
    if (process.env.NODE_ENV === "production") {
      throw new GeminiApiError(
        "サーバー側のAPP_ACCESS_TOKENが未設定です。管理者またはデプロイ設定を確認してください。",
        503,
        "CONFIGURATION_REQUIRED"
      );
    }
    // Development: allow without token
    return;
  }

  // Token is configured — verify the header
  const headerValue = request.headers.get(HEADER_NAME)?.trim() ?? "";

  if (headerValue !== configuredToken) {
    throw new GeminiApiError(
      "認証トークンが無効です。正しいAPP_ACCESS_TOKENを入力してください。",
      401,
      "UNAUTHORIZED"
    );
  }
}
