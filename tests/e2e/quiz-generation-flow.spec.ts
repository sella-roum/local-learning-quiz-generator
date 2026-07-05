import { test, expect } from "@playwright/test";
import { setupApiMocks } from "./helpers/api-mocks";
import { clearAppIndexedDb } from "./helpers/indexeddb";
import path from "path";
import fs from "fs";

test.describe("Quiz generation flow", () => {
  test.beforeEach(async ({ page, baseURL }) => {
    await page.goto(baseURL || "/");
    await clearAppIndexedDb(page);
    await setupApiMocks(page);
  });

  test("should upload a file, generate quiz, and save it", async ({ page }) => {
    // Create a temp text file for upload
    const tempFilePath = path.join(process.cwd(), "tests", "e2e", "fixtures", "test-e2e.txt");
    const fixtureDir = path.dirname(tempFilePath);
    if (!fs.existsSync(fixtureDir)) {
      fs.mkdirSync(fixtureDir, { recursive: true });
    }
    fs.writeFileSync(tempFilePath, "JavaScript is a programming language. IndexedDB is a browser database. Quizzes help learning.", "utf-8");

    try {
      // Navigate to files page
      await page.goto("/files");
      await expect(page.getByRole("heading", { name: "ファイル管理" })).toBeVisible();

      // Upload the text file via the file input
      const fileInput = page.getByTestId("file-upload-input");
      await fileInput.setInputFiles(tempFilePath);

      // Wait for the file to appear in the file list
      await expect(page.getByTestId("file-card").first()).toBeVisible({ timeout: 15000 });

      // Click "クイズ作成" button on the file card
      await page.getByTestId("create-quiz-button").first().click();

      // Should navigate to quiz creation page
      await expect(page).toHaveURL(/\/quizzes\/create/);

      // Set up category by selecting "新規カテゴリを作成" and filling a name
      // The category combobox is the 3rd combobox (after count and difficulty)
      await page.getByRole("combobox").nth(2).click();
      await page.getByRole("option", { name: "新規カテゴリを作成" }).click();
      await page.getByLabel("新規カテゴリ名").fill("E2E");

      // Click "クイズを自動生成" button
      await page.getByTestId("generate-quiz-button").click();

      // Wait for the review tab to show generated quizzes
      await expect(page.getByText("生成されたクイズ")).toBeVisible({ timeout: 15000 });

      // Click save button
      await page.getByTestId("save-generated-quizzes-button").click();

      // Should navigate to quizzes list
      await expect(page).toHaveURL(/\/quizzes/);

      // Verify the quiz is displayed in the list
      await expect(page.getByTestId("quiz-list-item").first()).toBeVisible({ timeout: 10000 });
    } finally {
      if (fs.existsSync(tempFilePath)) {
        fs.unlinkSync(tempFilePath);
      }
    }
  });
});
