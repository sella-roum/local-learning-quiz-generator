import { db } from "@/lib/db";
import { useLiveQuery } from "dexie-react-hooks";

export function useQuizCategories(): string[] {
  const categories = useLiveQuery(async () => {
    const quizzes = await db.quizzes.toArray();
    const categorySet = new Set(
      quizzes.map((q) => q.category).filter((c): c is string => Boolean(c && c.trim()))
    );
    return Array.from(categorySet).sort((a, b) => a.localeCompare(b));
  }, []);

  return categories ?? [];
}
