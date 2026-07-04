import {
  normalizeGeneratedQuizzes,
  type GenerateQuizNormalized,
} from "@/lib/quiz-normalizer";
import { validatePayloadSize } from "@/lib/limits";
import { APP_ACCESS_TOKEN_STORAGE_KEY } from "@/lib/app-access-token-storage";

export type GenerateQuiz = GenerateQuizNormalized;

export interface GenerateQuizzesResult {
  quizzes: GenerateQuiz[];
  rejectedCount: number;
  modelId?: string;
  fallbackUsed?: boolean;
}

interface ApiSuccessResponse<TData, TMeta = ApiResponseMeta> {
  data: TData;
  meta?: TMeta;
}

interface ApiResponseMeta {
  modelId?: string;
  fallbackUsed?: boolean;
  rejectedCount?: number;
  elapsedMs?: number;
}

interface ApiErrorEnvelope {
  error?: string | {
    message?: string;
    code?: string;
    status?: number;
    retryable?: boolean;
  };
  code?: string;
}

interface GenerateQuizOptions {
  count?: number;
  difficulty?: "easy" | "medium" | "hard";
  category?: string;
  prompt?: string;
}

interface GenerateQuizRequestBody {
  keywords: string[];
  options: {
    count: number;
    difficulty: "easy" | "medium" | "hard";
    category: string;
    prompt: string;
  };
  fileContent?: string;
  fileType?: string;
  summary?: string;
  structure?: string;
}

interface ExtractKeywordsRequestBody {
  fileContent: string;
  fileType: string;
}

function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(APP_ACCESS_TOKEN_STORAGE_KEY);
}

function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const token = getStoredToken();
  if (token) {
    headers["X-App-Access-Token"] = token;
  }
  return headers;
}

/** Returns the error code (e.g. "UNAUTHORIZED", "CONFIGURATION_REQUIRED") from an error, or undefined. */
export function getErrorCode(error: unknown): string | undefined {
  if (error instanceof Error) {
    return (error as unknown as Record<string, unknown>).code as string | undefined;
  }
  return undefined;
}

async function readApiError(
  response: Response,
  fallbackMessage: string
): Promise<Error> {
  let errorData: ApiErrorEnvelope | null = null;

  try {
    errorData = await response.json();
  } catch {
    errorData = null;
  }

  // Support both new { error: { message, code } } and old { error: string, code? } formats
  const getMessage = (): string | undefined => {
    if (!errorData) return undefined;
    if (typeof errorData.error === "object" && errorData.error !== null) {
      return errorData.error.message;
    }
    if (typeof errorData.error === "string") {
      return errorData.error;
    }
    return undefined;
  };

  const getCode = (): string | undefined => {
    if (!errorData) return undefined;
    if (typeof errorData.error === "object" && errorData.error !== null) {
      return errorData.error.code || errorData.code;
    }
    return errorData.code;
  };

  const code = getCode();

  const errMsg = getMessage();

  // URL系error codeは汎用413/502判定より前に処理する
  if (code === "URL_VALIDATION_ERROR") {
    const err = new Error(
      errMsg || "無効なURLです。正しいURLを入力してください。"
    );
    (err as unknown as Record<string, unknown>).code = "URL_VALIDATION_ERROR";
    return err;
  }

  if (
    code === "URL_FETCH_FAILED" ||
    code === "URL_FETCH_TIMEOUT" ||
    code === "URL_FETCH_EMPTY"
  ) {
    const err = new Error(errMsg || "URL本文の取得に失敗しました。");
    (err as unknown as Record<string, unknown>).code = code;
    return err;
  }

  if (code === "URL_CONTENT_TOO_LARGE") {
    const err = new Error(errMsg || "URL本文が長すぎます。");
    (err as unknown as Record<string, unknown>).code = "URL_CONTENT_TOO_LARGE";
    return err;
  }

  if (response.status === 401 && code === "UNAUTHORIZED") {
    const err = new Error(
      "認証トークンが無効です。正しいAPP_ACCESS_TOKENを入力してください。"
    );
    (err as unknown as Record<string, unknown>).code = "UNAUTHORIZED";
    return err;
  }

  if (response.status === 503 && code === "CONFIGURATION_REQUIRED") {
    const err = new Error(
      "サーバー側のAPP_ACCESS_TOKENが未設定です。管理者またはデプロイ設定を確認してください。"
    );
    (err as unknown as Record<string, unknown>).code = "CONFIGURATION_REQUIRED";
    return err;
  }

  if (response.status === 413 || code === "AI_PAYLOAD_TOO_LARGE") {
    return new Error(
      "内容が大きすぎます。ファイルサイズまたは本文量を減らしてください。"
    );
  }

  if (response.status === 429 || code === "AI_RATE_LIMITED") {
    const err = new Error(
      "Gemini APIのレート制限またはquotaに達しました。時間をおいて再試行してください。"
    );
    (err as unknown as Record<string, unknown>).code = "AI_RATE_LIMITED";
    return err;
  }

  if (response.status === 502 || code === "AI_PROVIDER_ERROR") {
    const err = new Error(
      errMsg || "Gemini API側でエラーが発生しました。時間をおいて再試行してください。"
    );
    (err as unknown as Record<string, unknown>).code = "AI_PROVIDER_ERROR";
    return err;
  }

  if (code === "GEMINI_API_KEY_MISSING") {
    return new Error(
      "Gemini APIキーが設定されていません。.env.local に GEMINI_API_KEY を設定してください。"
    );
  }

  const statusCode = code ? `${code}` : `HTTP ${response.status}`;
  return new Error(
    errMsg || `${fallbackMessage} (${statusCode})`
  );
}

export async function extractKeywordsAndSummary(
  file: File,
  fileContent: string | ArrayBuffer
): Promise<{ keywords: string[]; summary: string; structure: string; modelId?: string; fallbackUsed?: boolean }> {
  try {
    // ファイルタイプに応じてリクエストボディを作成
    let requestBody: ExtractKeywordsRequestBody = {
      fileContent: "",
      fileType: file.type,
    };

    if (file.type.startsWith("text/")) {
      // テキストファイルの場合
      requestBody = {
        fileContent: typeof fileContent === "string" ? fileContent : "",
        fileType: file.type,
      };
    } else if (
      file.type === "application/pdf" ||
      file.type.startsWith("image/")
    ) {
      const base64 = await arrayBufferToBase64(
        typeof fileContent === "string"
          ? (new TextEncoder().encode(fileContent).buffer as ArrayBuffer)
          : (fileContent as ArrayBuffer)
      );

      if (!base64) {
        throw new Error(
          file.type === "application/pdf"
            ? "PDFファイルの内容が空です"
            : "画像ファイルの内容が空です"
        );
      }

      requestBody = {
        fileContent: base64,
        fileType: file.type,
      };
    }

    // ペイロードサイズ検証 (fetch前に実施)
    const payloadError = validatePayloadSize(
      requestBody.fileType,
      requestBody.fileContent
    );

    if (payloadError) {
      throw new Error(payloadError);
    }

    // APIを呼び出す
    const response = await fetch("/api/extract-keywords-summary", {
      method: "POST",
      headers: buildHeaders(),
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      throw await readApiError(
        response,
        "キーワードと概要の抽出に失敗しました"
      );
    }

    const json = await response.json();
    // 新形式 { data, meta }
    if (json && typeof json.data === "object" && json.data !== null) {
      return {
        keywords: json.data.keywords || [],
        summary: json.data.summary || "",
        structure: json.data.structure || "",
        modelId: json.meta?.modelId,
        fallbackUsed: json.meta?.fallbackUsed,
      };
    }
    // 旧形式 top-level (互換)
    return {
      keywords: json.keywords || [],
      summary: json.summary || "",
      structure: json.structure || "",
      modelId: json.modelId,
      fallbackUsed: json.fallbackUsed,
    };
  } catch (error) {
    console.error("キーワードと概要の抽出中にエラーが発生しました:", error);
    // AI解析失敗時はthrowする（エラー用キーワードを返さない）
    throw error;
  }
}

function shouldRethrowUserFacingError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  const code = (error as unknown as Record<string, unknown>).code;

  // Always rethrow auth/token errors so UI can show modals
  if (code === "UNAUTHORIZED" || code === "CONFIGURATION_REQUIRED") {
    return true;
  }

  // Always rethrow AI error codes for user-friendly messages
  if (
    code === "AI_RATE_LIMITED" ||
    code === "AI_PAYLOAD_TOO_LARGE" ||
    code === "AI_PROVIDER_ERROR"
  ) {
    return true;
  }

  // Always rethrow URL fetch errors for user-friendly messages
  if (
    code === "URL_VALIDATION_ERROR" ||
    code === "URL_FETCH_FAILED" ||
    code === "URL_FETCH_TIMEOUT" ||
    code === "URL_FETCH_EMPTY" ||
    code === "URL_CONTENT_TOO_LARGE"
  ) {
    return true;
  }

  return (
    error.message.includes("長すぎます") ||
    error.message.includes("大きすぎます") ||
    error.message.includes("内容が空です") ||
    error.message.includes("413") ||
    error.message.includes("内容が大きすぎます") ||
    error.message.includes("Gemini APIキーが設定されていません")
  );
}

// クイズを生成するAPI呼び出し
export async function generateQuizzes(
  file: File,
  fileContent: string | ArrayBuffer,
  keywords: string[],
  summary: string,
  structure: string,
  options?: GenerateQuizOptions
): Promise<GenerateQuizzesResult> {
  try {
    // ファイルタイプに応じてリクエストボディを作成
    const requestBody: GenerateQuizRequestBody = {
      keywords,
      summary,
      structure,
      options: {
        count: options?.count || 5,
        difficulty: options?.difficulty || "medium",
        category: options?.category || "一般",
        prompt: options?.prompt || "",
      },
    };

    // PDFファイルの場合、ファイルの内容を直接取得
    if (file.type === "application/pdf") {
      const arrayBuffer = await file.arrayBuffer();
      const base64 = await arrayBufferToBase64(arrayBuffer);

      if (!base64) {
        throw new Error("PDFファイルのエンコードに失敗しました");
      }

      requestBody.fileContent = base64;
      requestBody.fileType = file.type;
    } else if (file.type.startsWith("text/")) {
      // テキストファイルの場合
      if (typeof fileContent !== "string" || fileContent.trim() === "") {
        throw new Error("テキストファイルの内容が空です");
      }
      requestBody.fileContent = fileContent as string;
      requestBody.fileType = file.type;
    } else if (file.type.startsWith("image/")) {
      const arrayBuffer = await file.arrayBuffer();
      const base64 = await arrayBufferToBase64(arrayBuffer);

      if (!base64) {
        throw new Error("画像ファイルのエンコードに失敗しました");
      }

      requestBody.fileContent = base64;
      requestBody.fileType = file.type;
    }

    // ファイル内容とタイプの存在検証
    if (!requestBody.fileContent || !requestBody.fileType) {
      throw new Error("ファイル内容またはファイルタイプが提供されていません");
    }

    // ペイロードサイズ検証
    const payloadError = validatePayloadSize(
      requestBody.fileType,
      requestBody.fileContent
    );

    if (payloadError) {
      throw new Error(payloadError);
    }

    // APIを呼び出す
    const response = await fetch("/api/generate-quiz", {
      method: "POST",
      headers: buildHeaders(),
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      throw await readApiError(response, "クイズ生成に失敗しました");
    }

    const json = await response.json();
    // 新形式 { data, meta }
    if (json && typeof json.data === "object" && json.data !== null) {
      const rawQuizzes = Array.isArray(json.data.quizzes) ? json.data.quizzes : [];
      const { quizzes, rejectedCount } = normalizeGeneratedQuizzes(rawQuizzes, {
        category: options?.category || "一般",
        difficulty: options?.difficulty || "medium",
      });
      if (quizzes.length === 0) {
        throw new Error(
          "保存可能なクイズが生成されませんでした。条件を変えて再生成してください。"
        );
      }
      return {
        quizzes,
        rejectedCount: (json.meta?.rejectedCount ?? 0) + rejectedCount,
        modelId: json.meta?.modelId,
        fallbackUsed: json.meta?.fallbackUsed,
      };
    }
    // 旧形式 top-level (互換)
    const rawQuizzes = Array.isArray(json.quizzes) ? json.quizzes : [];
    const { quizzes, rejectedCount } = normalizeGeneratedQuizzes(rawQuizzes, {
      category: options?.category || "一般",
      difficulty: options?.difficulty || "medium",
    });
    if (quizzes.length === 0) {
      throw new Error(
        "保存可能なクイズが生成されませんでした。条件を変えて再生成してください。"
      );
    }
    return {
      quizzes,
      rejectedCount,
      modelId: json.modelId,
      fallbackUsed: json.fallbackUsed,
    };
  } catch (error) {
    console.error("クイズ生成中にエラーが発生しました:", error);
    throw error;
  }
}

export async function fetchUrlContent(
  url: string
): Promise<{ content: string; normalizedUrl: string }> {
  const response = await fetch("/api/fetch-url", {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify({ url }),
  });

  if (!response.ok) {
    throw await readApiError(response, "URL本文の取得に失敗しました");
  }

  return response.json();
}

// ArrayBufferをBase64に変換する関数
function arrayBufferToBase64(buffer: ArrayBuffer): Promise<string> {
  return new Promise((resolve, reject) => {
    try {
      const blob = new Blob([buffer]);
      const reader = new FileReader();
      reader.onloadend = () => {
        try {
          const base64String = reader.result as string;
          // data:image/jpeg;base64, の部分を削除
          const base64 = base64String.split(",")[1];
          resolve(base64);
        } catch (parseError) {
          reject(parseError);
        }
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    } catch (error) {
      reject(error);
    }
  });
}
