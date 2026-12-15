import { expect, test } from "@playwright/test";
import { binderSummary, filledPockets, offlineServices, openApp } from "./helpers";

test.beforeEach(async ({ page }) => {
  await offlineServices(page);
});

test("opens on the sample binder without errors", async ({ page }) => {
  const errors = await openApp(page);
  await expect(binderSummary(page)).toHaveText(/12 cards · 4 pages/);
  await expect(filledPockets(page)).toHaveCount(9); // the first spread
  await expect(page.getByText("Card pictures aren't loading")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("search, select and place a card, then undo and redo", async ({ page }) => {
  await openApp(page);
  await page.getByRole("textbox", { name: "Search every Pokémon card" }).fill("4/102");
  await expect(page.getByText(/^\d+ match(es)?$/)).toBeVisible();
  await page.getByRole("button", { name: /^Charizard, Base 4\./ }).click();
  await expect(page.getByText("Tap a pocket to place Charizard.")).toBeVisible();
  await page.getByRole("button", { name: "Empty pocket 4 on page 1" }).click();
  await expect(page.getByRole("button", { name: "Charizard, page 1 pocket 4. Click to pick up and move." })).toBeVisible();
  await expect(binderSummary(page)).toHaveText(/13 cards/);

  await page.locator("body").click({ position: { x: 5, y: 890 } }); // focus off the search box
  await page.keyboard.press("Control+z");
  await expect(page.getByRole("button", { name: "Empty pocket 4 on page 1" })).toBeVisible();
  await expect(binderSummary(page)).toHaveText(/12 cards/);
  await page.keyboard.press("Control+Shift+z");
  await expect(binderSummary(page)).toHaveText(/13 cards/);
});

test("take a card out and put it back with undo", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "Take Kricketune out" }).click({ force: true });
  await expect(page.getByText(/Kricketune taken out/)).toBeVisible();
  await expect(binderSummary(page)).toHaveText(/11 cards/);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(binderSummary(page)).toHaveText(/12 cards/);
});

test("move a card by picking it up and dropping it on another pocket", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: /^Lapras, page 2 pocket 1\./ }).click();
  await expect(page.getByText("Moving Lapras. Tap another pocket to swap.")).toBeVisible();
  await page.getByRole("button", { name: "Empty pocket 9 on page 2" }).click();
  await expect(page.getByRole("button", { name: /^Lapras, page 2 pocket 9\./ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Empty pocket 1 on page 2" })).toBeVisible();
  await expect(binderSummary(page)).toHaveText(/12 cards/);
});

test("turn pages with the keyboard and the page dots", async ({ page }) => {
  await openApp(page);
  const dots = page.getByRole("group", { name: "Jump to spread" });
  await expect(dots.getByRole("button", { name: "Pages 1–2" })).toHaveClass(/on/);
  await page.keyboard.press("ArrowRight");
  await expect(dots.getByRole("button", { name: "Pages 3–4" })).toHaveClass(/on/);
  await expect(page.getByRole("button", { name: /^Bulbasaur, page 3 pocket 1\./ }).or(page.getByRole("button", { name: /page 3 pocket 1/ })).first()).toBeVisible();
  await dots.getByRole("button", { name: "Pages 1–2" }).click();
  await expect(dots.getByRole("button", { name: "Pages 1–2" })).toHaveClass(/on/);
});

test("shows the binder's value once prices arrive", async ({ page }) => {
  await openApp(page);
  // 12 cards at $10
  await expect(page.locator(".binder-workspace")).toContainText("$120.00", { timeout: 15_000 });
  await expect(page.getByText("12 of 12 priced")).toBeVisible();
});

test("add a whole set from the set browser", async ({ page }) => {
  await openApp(page);
  await page.getByRole("tab", { name: "Sets" }).click();
  await page.getByRole("textbox", { name: "Search every Pokémon card" }).fill("Astral Radiance Trainer");
  await page.getByText("Astral Radiance Trainer Gallery").first().click();
  await page.getByRole("button", { name: /Add whole set to binder/ }).click();
  await expect(page.getByText(/30 cards added on pages/)).toBeVisible();
  await expect(binderSummary(page)).toHaveText(/42 cards · 6 pages/);
});

test("changing pocket size keeps every card", async ({ page }) => {
  await openApp(page);
  await page.getByRole("tab", { name: "Style" }).click();
  await page.locator(".customizer").getByRole("button", { name: /^4\b/ }).click();
  await expect(page.getByText(/re-flowed to 4 pockets/)).toBeVisible();
  await expect(binderSummary(page)).toHaveText(/12 cards · 4 pages/);
  await expect(filledPockets(page)).toHaveCount(8);
});

test("changes survive a reload", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: "Take Kricketune out" }).click({ force: true });
  await expect(binderSummary(page)).toHaveText(/11 cards/);
  await page.waitForTimeout(600); // saves after a short pause
  await page.reload();
  await expect(binderSummary(page)).toHaveText(/11 cards/, { timeout: 20_000 });
});
