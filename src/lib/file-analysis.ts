import { db, type FileItem } from "@/lib/db";
import { extractKeywordsAndSummary } from "@/lib/api-utils";
import { PROMPT_VERSIONS } from "@/lib/prompt-versions";

export function isAnalysisInterrupted(file: FileItem): boolean {
  if (file.analysisStatus !== "pending") return false;
  if (!file.analysisStartedAt) return false;
  const elapsed = Date.now() - file.analysisStartedAt.getTime();
  return elapsed >= 10 * 60 * 1000;
}

export function getAnalysisDisplayStatus(file: FileItem): {
  label: string;
  variant: "success" | "failed" | "pending" | "interrupted" | "unknown";
} {
  if (file.analysisStatus === "success") {
    return { label: "解析済み", variant: "success" };
  }
  if (file.analysisStatus === "failed") {
    return { label: "解析失敗", variant: "failed" };
  }
  if (file.analysisStatus === "pending") {
    if (isAnalysisInterrupted(file)) {
      return { label: "解析中断", variant: "interrupted" };
    }
    return { label: "解析中", variant: "pending" };
  }
  return { label: "旧データ", variant: "unknown" };
}

export function shouldWarnBeforeGeneration(file: FileItem): boolean {
  if (file.analysisStatus === "failed") return true;
  if (file.analysisStatus === "pending" && isAnalysisInterrupted(file)) return true;
  return false;
}

export async function analyzeFileItem(
  file: FileItem,
  fileContent: string | ArrayBuffer,
  onProgress?: (progress: number) => void
): Promise<FileItem> {
  const now = new Date();

  await db.files.update(file.id!, {
    analysisStatus: "pending",
    analysisStartedAt: now,
    analysisPromptVersion: PROMPT_VERSIONS.keywordSummary,
    analysisError: undefined,
  });

  onProgress?.(60);

  try {
    const fileObj = new File([file.blob], file.name, { type: file.type });
    const result = await extractKeywordsAndSummary(fileObj, fileContent);

    onProgress?.(90);

    await db.files.update(file.id!, {
      keywords: result.keywords,
      summary: result.summary,
      structure: result.structure,
      analysisStatus: "success",
      analysisError: undefined,
      analysisModel: result.modelId,
      analysisPromptVersion: PROMPT_VERSIONS.keywordSummary,
      analyzedAt: new Date(),
    });

    const updated = await db.files.get(file.id!);
    onProgress?.(100);
    return updated ?? file;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "AI解析に失敗しました";

    await db.files.update(file.id!, {
      analysisStatus: "failed",
      analysisError: errorMessage,
    });

    const updated = await db.files.get(file.id!);
    onProgress?.(100);
    return updated ?? file;
  }
}
