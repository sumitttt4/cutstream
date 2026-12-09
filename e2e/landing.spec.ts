import { expect, test } from "@playwright/test";

test.describe("landing page", () => {
  test("explains the product and links into the studio", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toContainText("studio launch videos");
    for (const id of ["fixes", "features", "toolkit", "how", "shortcuts", "pricing", "faq"]) {
      await expect(page.locator(`#${id}`)).toHaveCount(1);
    }
    // The competitor comparison table was removed.
    await expect(page.locator("#compare")).toHaveCount(0);
    await expect(page.getByRole("table")).toHaveCount(0);

    // FAQ items open.
    const faq = page.locator("details", { hasText: "Do I need the Chrome extension?" });
    await faq.locator("summary").click();
    await expect(faq).toHaveAttribute("open", "");

    await page.getByRole("banner").getByRole("link", { name: "Open studio" }).click();
    await expect(page).toHaveURL(/\/studio$/);
    expect(errors).toEqual([]);
  });

  test("fits a phone screen without horizontal scrolling", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("pricing page shows the plans", async ({ page }) => {
    await page.goto("/pricing");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Free to record and auto-cut");
  });
});

test("checkout redirect fills in the licence key and clears it from the address bar", async ({ page }) => {
  await page.goto("/upgrade/success?payment_id=pay_test&status=succeeded&license_key=PRO-AAAA-BBBB-CCCC-DDDD");
  await expect(page.getByLabel("Licence key")).toHaveValue("PRO-AAAA-BBBB-CCCC-DDDD");
  await expect(page).toHaveURL(/\/upgrade\/success$/);
  // No Dodo config in the test build: activation reports the server as unreachable instead of failing silently.
  await expect(page.getByRole("alert")).toBeVisible();
});
