import { test, expect } from "@playwright/test";
import { clearAppIndexedDb, seedQuizzes, seedSession } from "./helpers/indexeddb";
import { MOCK_QUIZZES, MOCK_IN_PROGRESS_SESSION } from "./helpers/test-data";

test.describe("Quiz play flow", () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await page.goto(baseURL || "/");
    await clearAppIndexedDb(page);
  });

  test("should play a seeded quiz, save answer, and show results", async ({ page }) => {
    // Seed quiz and session into IndexedDB
    await seedQuizzes(page, MOCK_QUIZZES);
    await seedSession(page, MOCK_IN_PROGRESS_SESSION);

    // Navigate directly to session page
    await page.goto("/play/session?sessionId=e2e-session-1&timeLimit=30");
    await expect(page).toHaveURL(/\/play\/session/, { timeout: 10000 });

    // Wait for the quiz question to appear (CardTitle with the question text)
    await expect(page.getByText("Playwrightは何に使われるツールですか？")).toBeVisible({ timeout: 15000 });

    // Click the first answer option button
    const answerButton = page.getByRole("button").filter({ hasText: "A" }).first();
    await answerButton.click();

    // Wait for the next-question-button to appear (feedback phase)
    const nextButton = page.getByTestId("next-question-button");
    await expect(nextButton).toBeVisible({ timeout: 10000 });

    // Click to navigate to results (only one question, so this goes to results)
    await nextButton.click();

    // Should navigate to results page
    await expect(page).toHaveURL(/\/results/, { timeout: 10000 });

    // Verify results are displayed
    await expect(page.getByTestId("session-result-summary")).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("heading", { name: "クイズ結果" })).toBeVisible();
  });

  test("should allow rapid clicks without duplicate result saving", async ({ page }) => {
    // Seed quiz and session
    await seedQuizzes(page, MOCK_QUIZZES);
    await seedSession(page, MOCK_IN_PROGRESS_SESSION);

    // Navigate directly to session page
    await page.goto("/play/session?sessionId=e2e-session-1&timeLimit=30");
    await expect(page.getByText("Playwrightは何に使われるツールですか？")).toBeVisible({ timeout: 15000 });

    // Rapid click the first option multiple times
    const answerButton = page.getByRole("button").filter({ hasText: "A" }).first();
    await answerButton.click({ clickCount: 3 });

    // Wait for feedback (next-question-button appears)
    const nextButton = page.getByTestId("next-question-button");
    await expect(nextButton).toBeVisible({ timeout: 10000 });

    // Navigate to results
    await nextButton.click();
    await expect(page).toHaveURL(/\/results/, { timeout: 10000 });

    // Count results in IndexedDB
    const resultCount = await page.evaluate(async () => {
      return new Promise<number>((resolve, reject) => {
        const request = indexedDB.open("QuizDatabase");
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains("results")) {
            request.result.createObjectStore("results", { keyPath: "id", autoIncrement: true });
          }
        };
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction("results", "readonly");
          const store = tx.objectStore("results");
          const countRequest = store.count();
          countRequest.onsuccess = () => resolve(countRequest.result);
          countRequest.onerror = () => reject(countRequest.error);
        };
        request.onerror = () => reject(request.error);
      });
    });
    expect(resultCount).toBe(1);
  });
});
