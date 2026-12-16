import { expect, test } from "@playwright/test";
import { offlineServices, openApp } from "./helpers";

test("pick a plain cover colorway and keep it", async ({ page }) => {
  await offlineServices(page);
  await openApp(page);
  await page.getByRole("tab", { name: "Style" }).click();
  await page.getByRole("group", { name: "Cover colors" }).getByRole("button", { name: "Pikachu" }).click();
  await page.getByRole("button", { name: "Cover", exact: true }).first().click();
  const cover = page.locator(".cover-face").first();
  await expect(cover).toBeVisible();
  await expect(cover).toHaveCSS("--cover", "#f2c12e");
  await expect(cover).toHaveCSS("--strap", "#2b2b2b");
  await expect(cover).toHaveClass(/light/); // dark lettering on a yellow cover
  await expect(page.locator(".cover-face svg")).toHaveCount(0); // no drawings
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.getByRole("complementary", { name: "Card library" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("tab", { name: "Style" }).click();
  await expect(page.getByRole("group", { name: "Cover colors" }).getByRole("button", { name: "Pikachu" })).toHaveAttribute("aria-pressed", "true");
});
