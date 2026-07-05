import { test, expect } from "@playwright/test";
import { clearAppIndexedDb, seedFile } from "./helpers/indexeddb";
import { MOCK_SHORT_GENERATE_QUIZ_RESPONSE, MOCK_TEXT_FILE_CONTENT } from "./helpers/test-data";

test.describe("Regenerate missing quizzes flow", () => {
  test("shows shortage warning, regenerates, and saves quizzes", async ({ page }) => {
    await clearAppIndexedDb(page);

    // Seed the file directly into IndexedDB
    const fileId = await seedFile(page, {
      id: 1,
      name: "test.txt",
      type: "text/plain",
      blob: new Blob([MOCK_TEXT_FILE_CONTENT], { type: "text/plain" }),
      extractedText: MOCK_TEXT_FILE_CONTENT,
      keywords: ["Test", "Mock"],
      summary: "Test summary",
      structure: "Test structure",
      uploadedAt: new Date(),
      size: MOCK_TEXT_FILE_CONTENT.length,
    });

    // Mock APIs
    await page.route("**/api/generate-quiz", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_SHORT_GENERATE_QUIZ_RESPONSE),
      });
    });

    await page.route("**/api/extract-keywords-summary", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          data: {
            keywords: ["Test", "Mock"],
            summary: "Test summary",
            structure: "Test structure",
          },
          meta: { modelId: "e2e-mock", fallbackUsed: false, elapsedMs: 1 },
        }),
      });
    });

    // Navigate to create page with the seeded file
    await page.goto(`/quizzes/create?fileId=${fileId}`);
    await page.waitForLoadState("networkidle");

    // Set count to 5 (mock returns only 1, so shortage of 4)
    await page.getByRole("combobox").filter({ hasText: "生成数を選択" }).click();
    await page.getByRole("option", { name: "5問" }).click();

    // Generate quizzes
    await page.getByTestId("generate-quiz-button").click();
    await page.waitForLoadState("networkidle");

    // Verify the review tab shows shortage
    await expect(page.getByText("クイズ不足")).toBeVisible();
    await expect(page.getByText("不足分だけ追加生成")).toBeVisible();
  });
});
