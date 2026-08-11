import { test, expect } from "@playwright/test";
import {
  clearAppIndexedDb,
  clearQuizzes,
  countQuizzes,
  seedQuizzes,
} from "./helpers/indexeddb";
import { MOCK_QUIZZES } from "./helpers/test-data";

test.describe("Import/Export flow", () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await page.goto(baseURL || "/");
    await clearAppIndexedDb(page);
  });

  test("should export seeded quizzes and verify metadata, then import back", async ({ page }) => {
    // Seed quizzes
    await seedQuizzes(page, MOCK_QUIZZES);

    // Navigate to quizzes page
    await page.goto("/quizzes");
    await expect(page.getByRole("heading", { name: "クイズ一覧" })).toBeVisible();

    // Verify seed data appears
    await expect(page.getByTestId("quiz-list-item").first()).toBeVisible({ timeout: 10000 });

    // Click "エクスポート" button
    await page.getByRole("button", { name: "エクスポート", exact: true }).click();

    // Wait for export dialog
    const exportDialog = page.getByRole("dialog");
    await expect(exportDialog).toBeVisible();
    await expect(
      exportDialog.getByRole("heading", { name: "クイズをエクスポート" })
    ).toBeVisible();

    // Select all quizzes for export
    await exportDialog.getByRole("button", { name: "全て選択", exact: true }).click();

    // Click export button in dialog to trigger download
    const downloadPromise = page.waitForEvent("download");
    await exportDialog
      .getByRole("button", { name: "エクスポート", exact: true })
      .click();
    const download = await downloadPromise;

    // Read the downloaded file content
    const downloadedContent = await (await download.createReadStream()).toArray();
    const content = Buffer.concat(downloadedContent).toString("utf-8");
    const exportData = JSON.parse(content);

    // Verify export structure
    expect(exportData.version).toBe("1.0");
    expect(Array.isArray(exportData.quizzes)).toBe(true);
    expect(exportData.quizzes.length).toBeGreaterThanOrEqual(1);

    // Verify metadata fields
    const exportedQuiz = exportData.quizzes[0];
    expect(exportedQuiz).toHaveProperty("sourceFileName");
    expect(exportedQuiz).toHaveProperty("generationModel");
    expect(exportedQuiz).toHaveProperty("generationPromptVersion");
    expect(exportedQuiz).toHaveProperty("generationOptions");
    expect(exportedQuiz).toHaveProperty("generatedAt");
    expect(exportedQuiz).toHaveProperty("generationSource");
    expect(exportedQuiz).toHaveProperty("fallbackUsed");

    // Clear all quizzes from IndexedDB
    await clearQuizzes(page);

    // Reload page to reflect cleared state
    await page.reload();
    await expect(page.getByRole("heading", { name: "クイズがありません" })).toBeVisible({ timeout: 10000 });

    // Click "インポート" button
    const openImportButton = page.getByTitle("JSONファイルからクイズをインポート");
    await expect(openImportButton).toBeVisible();
    await openImportButton.click();

    // Wait for import dialog
    const importDialog = page.getByRole("dialog");
    await expect(importDialog).toBeVisible();
    await expect(
      importDialog.getByRole("heading", { name: "クイズをインポート" })
    ).toBeVisible();

    // Upload the exported JSON file
    const importFileInput = importDialog.getByLabel("JSONファイルを選択", {
      exact: false,
    });
    await importFileInput.setInputFiles({
      name: "e2e-export-test.json",
      mimeType: "application/json",
      buffer: Buffer.from(content),
    });

    // Wait for the import button to appear (file validated, quizzes shown)
    const importButton = importDialog.getByRole("button", {
      name: "インポート",
      exact: true,
    });
    await expect(importButton).toBeVisible();

    // Click import to trigger the actual import
    await importButton.click();

    // Wait for the database update and dialog close, then quizzes appear
    await expect
      .poll(() => countQuizzes(page))
      .toBe(exportData.quizzes.length);
    await expect(importDialog).toBeHidden({ timeout: 5000 });
    await expect(page.getByTestId("quiz-list-item").first()).toBeVisible();

    // Verify the imported quiz displays correctly
    await expect(page.getByText(exportData.quizzes[0].question)).toBeVisible();
  });
});
