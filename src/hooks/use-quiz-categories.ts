import { db } from "@/lib/db";
import { useLiveQuery } from "dexie-react-hooks";
import { normalizeCategoryName } from "@/lib/category-management";

export function useQuizCategories(): string[] {
  const categories = useLiveQuery(async () => {
    const quizzes = await db.quizzes.toArray();
    const categorySet = new Set(
      quizzes.map((q) => normalizeCategoryName(q.category || "")).filter(Boolean)
    );
    return Array.from(categorySet).sort((a, b) => a.localeCompare(b));
  }, []);

  return categories ?? [];
}
