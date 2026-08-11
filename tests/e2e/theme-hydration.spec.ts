import { test, expect } from "@playwright/test";

function isHydrationMismatch(message: string): boolean {
  const normalizedMessage = message.replace(/\s+/g, " ").trim();

  return (
    /hydration failed/i.test(normalizedMessage) ||
    /hydration mismatch/i.test(normalizedMessage) ||
    /a tree hydrated.*server rendered html.*didn't match/i.test(
      normalizedMessage,
    ) ||
    /server rendered html.*didn't match.*client/i.test(normalizedMessage)
  );
}

test.describe("Theme hydration", () => {
  test("renders the system dark theme without hydration errors", async ({
    page,
  }) => {
    const hydrationErrors: string[] = [];

    page.on("console", (message) => {
      if (
        message.type() === "error" &&
        isHydrationMismatch(message.text())
      ) {
        hydrationErrors.push(message.text());
      }
    });

    page.on("pageerror", (error) => {
      if (isHydrationMismatch(error.message)) {
        hydrationErrors.push(error.message);
      }
    });

    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/quizzes");

    await expect(page.getByRole("heading", { name: "クイズ一覧" })).toBeVisible();

    const themeToggle = page.getByTitle("ライトモードに切り替え");
    await expect(themeToggle).toBeVisible();

    await themeToggle.click();
    await expect(page.getByTitle("ダークモードに切り替え")).toBeVisible();

    expect(hydrationErrors).toEqual([]);
  });
});
