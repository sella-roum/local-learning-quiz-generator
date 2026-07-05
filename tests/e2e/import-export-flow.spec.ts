import { test, expect } from "@playwright/test";
import { clearAppIndexedDb, seedQuizzes } from "./helpers/indexeddb";
import { MOCK_QUIZZES, MOCK_EXPORT_JSON } from "./helpers/test-data";
import path from "path";
import fs from "fs";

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
    await page.getByRole("button", { name: "エクスポート" }).click();

    // Wait for export dialog
    await expect(page.getByText("クイズをエクスポート")).toBeVisible({ timeout: 5000 });

    // Select all quizzes for export
    await page.getByRole("button", { name: "全て選択" }).click();

    // Click export button in dialog to trigger download
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "エクスポート" }).last().click();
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
    await page.evaluate(async () => {
      return new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("QuizDatabase");
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains("quizzes")) {
            request.result.createObjectStore("quizzes", { keyPath: "id", autoIncrement: true });
          }
        };
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction("quizzes", "readwrite");
          const store = tx.objectStore("quizzes");
          store.clear();
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
        request.onerror = () => reject(request.error);
      });
    });

    // Reload page to reflect cleared state
    await page.reload();
    await expect(page.getByRole("heading", { name: "クイズがありません" })).toBeVisible({ timeout: 10000 });

    // Click "インポート" button
    await page.getByRole("button", { name: "インポート" }).first().click();

    // Wait for import dialog
    await expect(page.getByRole("heading", { name: "クイズをインポート" })).toBeVisible({ timeout: 5000 });

    // Upload the exported JSON file
    const importFilePath = path.join(process.cwd(), "tests", "e2e", "fixtures", "e2e-export-test.json");
    const importFixtureDir = path.dirname(importFilePath);
    if (!fs.existsSync(importFixtureDir)) {
      fs.mkdirSync(importFixtureDir, { recursive: true });
    }
    fs.writeFileSync(importFilePath, JSON.stringify(MOCK_EXPORT_JSON));

    // Find the file input in the dialog and set the file
    const importFileInput = page.getByLabel("ファイルを選択", { exact: false }).first();
    await importFileInput.setInputFiles(importFilePath);

    // Wait for the import button to appear (file validated, quizzes shown)
    const importButton = page.getByRole("button", { name: "インポート" }).last();
    await expect(importButton).toBeVisible({ timeout: 10000 });

    // Click import to trigger the actual import
    await importButton.click();

    // Wait for import to complete and dialog to close, then quizzes appear
    await expect(page.getByTestId("quiz-list-item").first()).toBeVisible({ timeout: 15000 });

    // Verify the imported quiz displays correctly
    await expect(page.getByText("Playwrightは何に使われるツールですか？")).toBeVisible();

    // Clean up
    fs.unlinkSync(importFilePath);
  });
});
