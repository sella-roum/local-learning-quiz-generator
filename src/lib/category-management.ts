import type { Quiz } from "@/lib/db";
import { db } from "@/lib/db";

export const UNCATEGORIZED_LABEL = "未分類";

export function normalizeCategoryName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

export function validateCategoryName(name: string): { valid: boolean; message?: string } {
  const trimmed = name.trim();
  if (!trimmed) {
    return { valid: false, message: "カテゴリ名は空にできません" };
  }
  if (trimmed.length > 60) {
    return { valid: false, message: "カテゴリ名は60文字以内にしてください" };
  }
  if (/[/\\\n]/.test(trimmed)) {
    return { valid: false, message: "カテゴリ名に /, \\, 改行は使用できません" };
  }
  if (trimmed === UNCATEGORIZED_LABEL) {
    return { valid: false, message: `「${UNCATEGORIZED_LABEL}」は予約語のため使用できません` };
  }
  return { valid: true };
}

function getCategoryName(quiz: Quiz): string {
  const cat = quiz.category;
  if (!cat || cat.trim() === "") {
    return UNCATEGORIZED_LABEL;
  }
  return cat;
}

export function buildCategorySummaries(quizzes: Quiz[]): Array<{
  name: string;
  quizCount: number;
  isUncategorized: boolean;
}> {
  const map = new Map<string, number>();
  for (const quiz of quizzes) {
    const name = getCategoryName(quiz);
    map.set(name, (map.get(name) || 0) + 1);
  }

  const regular: Array<{ name: string; quizCount: number; isUncategorized: boolean }> = [];
  let uncategorized: { name: string; quizCount: number; isUncategorized: boolean } | null = null;

  for (const [name, count] of map) {
    if (name === UNCATEGORIZED_LABEL) {
      uncategorized = { name, quizCount: count, isUncategorized: true };
    } else {
      regular.push({ name, quizCount: count, isUncategorized: false });
    }
  }

  regular.sort((a, b) => a.name.localeCompare(b.name));

  if (uncategorized) {
    regular.push(uncategorized);
  }

  return regular;
}

export async function renameCategory(oldName: string, newName: string): Promise<number> {
  const normalizedOld = normalizeCategoryName(oldName);
  const normalizedNew = normalizeCategoryName(newName);

  if (normalizedOld === normalizedNew) {
    return 0;
  }

  const validation = validateCategoryName(normalizedNew);
  if (!validation.valid) {
    throw new Error(validation.message);
  }

  const quizzes = await db.quizzes.where("category").equals(normalizedOld).toArray();
  if (quizzes.length === 0) return 0;

  const now = new Date();
  await db.quizzes.where("category").equals(normalizedOld).modify({
    category: normalizedNew,
    updatedAt: now,
  });

  return quizzes.length;
}

export async function mergeCategories(sourceName: string, targetName: string): Promise<number> {
  const normalizedSource = normalizeCategoryName(sourceName);
  const normalizedTarget = normalizeCategoryName(targetName);

  if (normalizedSource === normalizedTarget) {
    throw new Error("統合元と統合先が同じです");
  }

  const validation = validateCategoryName(normalizedTarget);
  if (!validation.valid) {
    throw new Error(validation.message);
  }

  const sourceQuizzes = await db.quizzes.where("category").equals(normalizedSource).toArray();
  if (sourceQuizzes.length === 0) return 0;

  const now = new Date();
  await db.quizzes.where("category").equals(normalizedSource).modify({
    category: normalizedTarget,
    updatedAt: now,
  });

  return sourceQuizzes.length;
}

export async function assignUncategorizedQuizzes(targetName: string): Promise<number> {
  const normalizedTarget = normalizeCategoryName(targetName);

  const validation = validateCategoryName(normalizedTarget);
  if (!validation.valid) {
    throw new Error(validation.message);
  }

  const allQuizzes = await db.quizzes.toArray();
  const uncategorized = allQuizzes.filter((q) => !q.category || q.category.trim() === "");

  if (uncategorized.length === 0) return 0;

  const now = new Date();
  for (const quiz of uncategorized) {
    await db.quizzes.update(quiz.id as number, {
      category: normalizedTarget,
      updatedAt: now,
    });
  }

  return uncategorized.length;
}
