import { test, expect } from "@playwright/test";
import { clearAppIndexedDb, seedQuizzes } from "./helpers/indexeddb";
import { MOCK_MULTI_CATEGORY_QUIZZES } from "./helpers/test-data";

test.describe("Category management flow", () => {
  test("displays category list with counts", async ({ page }) => {
    await page.goto("/");
    await clearAppIndexedDb(page);
    await seedQuizzes(page, MOCK_MULTI_CATEGORY_QUIZZES);

    await page.goto("/categories");
    await page.waitForLoadState("networkidle");

    await expect(page.getByText("カテゴリ一覧")).toBeVisible();
    await expect(page.getByText("Science")).toBeVisible();
    await expect(page.getByText("Math")).toBeVisible();
    await expect(page.getByText("未分類", { exact: true }).first()).toBeVisible();
  });

  test("renames a category", async ({ page }) => {
    await page.goto("/");
    await clearAppIndexedDb(page);
    await seedQuizzes(page, MOCK_MULTI_CATEGORY_QUIZZES);

    await page.goto("/categories");
    await page.waitForLoadState("networkidle");

    // Select the rename source category via data-testid
    await page.getByTestId("rename-source-select").click();
    await page.getByRole("option", { name: "Science" }).click();

    // Enter new name
    await page.getByTestId("rename-target-input").fill("Biology");

    // Click rename button
    await page.getByTestId("rename-button").click();

    // Verify success message
    await expect(page.getByText("カテゴリ名を変更しました")).toBeVisible();

    // Verify quizzes page reflects change
    await page.goto("/quizzes");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("Biology", { exact: true }).first()).toBeVisible();
  });

  test("merges categories", async ({ page }) => {
    await page.goto("/");
    await clearAppIndexedDb(page);
    await seedQuizzes(page, MOCK_MULTI_CATEGORY_QUIZZES);

    await page.goto("/categories");
    await page.waitForLoadState("networkidle");

    // Select merge source via data-testid
    await page.getByTestId("merge-source-select").click();
    await page.getByRole("option", { name: "Math" }).click();

    // Select merge target via data-testid
    await page.getByTestId("merge-target-select").click();
    await page.getByRole("option", { name: "Science" }).click();

    // Click merge button
    await page.getByTestId("merge-button").click();

    await expect(page.getByText("カテゴリを統合しました")).toBeVisible();
  });

  test("organizes uncategorized quizzes", async ({ page }) => {
    await page.goto("/");
    await clearAppIndexedDb(page);
    await seedQuizzes(page, MOCK_MULTI_CATEGORY_QUIZZES);

    await page.goto("/categories");
    await page.waitForLoadState("networkidle");

    // Fill new category name via data-testid
    await page.getByTestId("assign-new-category-input").fill("Organized");

    await page.getByTestId("assign-button").click();

    await expect(page.getByText("未分類クイズを整理しました")).toBeVisible();
  });
});
