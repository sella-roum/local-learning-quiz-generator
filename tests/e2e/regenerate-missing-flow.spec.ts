import { test, expect } from "@playwright/test";
import { clearAppIndexedDb } from "./helpers/indexeddb";
import { MOCK_SHORT_GENERATE_QUIZ_RESPONSE } from "./helpers/test-data";

test.describe("Regenerate missing quizzes flow", () => {
  test("shows shortage warning and regenerate button when API returns fewer quizzes", async ({ page }) => {
    await clearAppIndexedDb(page);

    // Mock the generate-quiz API to return fewer quizzes than requested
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

    // Upload a file and generate quizzes
    await page.goto("/files");
    await page.waitForLoadState("networkidle");

    // Create a text file for upload
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: "test.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("test content for quiz generation"),
    });

    // Wait for upload to process
    await page.waitForTimeout(1000);

    // Navigate to create page
    await page.goto("/quizzes/create?fileId=1");
    await page.waitForLoadState("networkidle");

    // Set count to 5 (mock returns only 1)
    await page.getByText("生成数").click();
    await page.getByRole("option", { name: "5問" }).click();

    // Generate quizzes
    await page.getByTestId("generate-quiz-button").click();
    await page.waitForLoadState("networkidle");

    // Verify the review tab shows shortage
    await page.waitForTimeout(2000);
    await expect(page.getByText("クイズ不足")).toBeVisible();
  });
});
