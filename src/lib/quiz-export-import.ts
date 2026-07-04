import type { Quiz } from "@/lib/db";

export interface ExportedQuiz {
  category: string;
  question: string;
  options: string[];
  correctOptionIndex: number;
  explanation?: string;
  // v3: 生成メタデータ
  sourceFileName?: string;
  generationModel?: string;
  generationPromptVersion?: string;
  generationOptions?: {
    difficulty?: "easy" | "medium" | "hard";
    requestedCount?: number;
  };
  generatedAt?: string;
  generationSource?: "single-file" | "multi-file" | "import" | "manual";
  fallbackUsed?: boolean;
}

export interface QuizExportFile {
  version: string;
  exportedAt: string;
  quizzes: ExportedQuiz[];
}

export interface QuizImportResult {
  addedCount: number;
  skippedDuplicateCount: number;
  rejectedCount: number;
}

export const EXPORT_VERSION = "1.0";

export function convertQuizToExportFormat(quiz: Quiz): ExportedQuiz {
  return {
    category: quiz.category || "一般",
    question: quiz.question,
    options: [...quiz.options],
    correctOptionIndex: quiz.correctOptionIndex,
    explanation: quiz.explanation,
    sourceFileName: quiz.sourceFileName,
    generationModel: quiz.generationModel,
    generationPromptVersion: quiz.generationPromptVersion,
    generationOptions: quiz.generationOptions
      ? { ...quiz.generationOptions }
      : undefined,
    generatedAt:
      quiz.generatedAt instanceof Date
        ? quiz.generatedAt.toISOString()
        : undefined,
    generationSource: quiz.generationSource,
    fallbackUsed: quiz.fallbackUsed,
  };
}

export function generateExportJson(quizzes: Quiz[]): string {
  const exportData: QuizExportFile = {
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    quizzes: quizzes.map(convertQuizToExportFormat),
  };

  return JSON.stringify(exportData, null, 2);
}

export function createQuizDuplicateKey(input: {
  question?: unknown;
  options?: unknown;
  correctOptionIndex?: unknown;
}): string {
  const question = typeof input.question === "string" ? input.question.trim() : "";
  const options = Array.isArray(input.options)
    ? input.options.map((option) =>
        typeof option === "string" ? option.trim() : ""
      )
    : [];
  const correctOptionIndex =
    typeof input.correctOptionIndex === "number"
      ? input.correctOptionIndex
      : -1;

  return JSON.stringify({
    question,
    options,
    correctOptionIndex,
  });
}

export function downloadJson(jsonString: string, filename: string): void {
  const blob = new Blob([jsonString], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function validateImportedJson(jsonString: string): {
  valid: boolean;
  data?: QuizExportFile;
  error?: string;
} {
  try {
    const data = JSON.parse(jsonString);

    if (!data.version || data.version !== EXPORT_VERSION) {
      return {
        valid: false,
        error: `サポートされていないバージョンです: ${data.version || "不明"}`,
      };
    }

    if (!data.quizzes || !Array.isArray(data.quizzes)) {
      return {
        valid: false,
        error: "クイズデータが見つかりません",
      };
    }

    for (let i = 0; i < data.quizzes.length; i++) {
      const quiz = data.quizzes[i];

      if (!quiz.question || typeof quiz.question !== "string") {
        return {
          valid: false,
          error: `クイズ #${i + 1}: 問題文が不正です`,
        };
      }

      if (
        !quiz.options ||
        !Array.isArray(quiz.options) ||
        quiz.options.length !== 4
      ) {
        return {
          valid: false,
          error: `クイズ #${i + 1}: 選択肢は4つ必要です`,
        };
      }

      if (
        quiz.correctOptionIndex === undefined ||
        typeof quiz.correctOptionIndex !== "number" ||
        quiz.correctOptionIndex < 0 ||
        quiz.correctOptionIndex >= quiz.options.length
      ) {
        return {
          valid: false,
          error: `クイズ #${i + 1}: 正解の選択肢が不正です`,
        };
      }
    }

    return {
      valid: true,
      data: data as QuizExportFile,
    };
  } catch (error) {
    return {
      valid: false,
      error:
        "JSONの解析に失敗しました: " +
        (error instanceof Error ? error.message : String(error)),
    };
  }
}

export function convertImportedQuizToDbFormat(
  importedQuiz: ExportedQuiz
): Omit<Quiz, "id"> {
  let generatedAt: Date | undefined;
  if (typeof importedQuiz.generatedAt === "string") {
    try {
      generatedAt = new Date(importedQuiz.generatedAt);
      if (Number.isNaN(generatedAt.getTime())) {
        generatedAt = undefined;
      }
    } catch {
      generatedAt = undefined;
    }
  }

  return {
    category: importedQuiz.category || "一般",
    question: importedQuiz.question,
    options: [...importedQuiz.options],
    correctOptionIndex: importedQuiz.correctOptionIndex,
    explanation: importedQuiz.explanation,
    createdAt: new Date(),
    updatedAt: new Date(),
    sourceFileName: importedQuiz.sourceFileName,
    generationModel: importedQuiz.generationModel,
    generationPromptVersion: importedQuiz.generationPromptVersion,
    generationOptions: importedQuiz.generationOptions
      ? { ...importedQuiz.generationOptions }
      : undefined,
    generatedAt,
    generationSource: "import",
    fallbackUsed: importedQuiz.fallbackUsed,
  };
}
