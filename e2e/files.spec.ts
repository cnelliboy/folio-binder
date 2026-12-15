import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { binderSummary, offlineServices, openApp } from "./helpers";

test.beforeEach(async ({ page }) => {
  await offlineServices(page);
});

async function importJson(page: import("@playwright/test").Page, name: string, data: unknown) {
  await page.getByRole("tab", { name: "Info" }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Import" }).click();
  await (await chooser).setFiles({ name, mimeType: "application/json", buffer: Buffer.from(JSON.stringify(data)) });
}

test("export, then import the same binder", async ({ page }) => {
  await openApp(page);
  await page.getByRole("tab", { name: "Info" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export binder" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("into-the-green.folio.json");
  const data = JSON.parse(readFileSync((await file.path())!, "utf8"));
  expect(data.folio).toBe(2);

  await importJson(page, "copy.folio.json", data);
  await expect(page.getByText("Imported “Into the green”.")).toBeVisible();
  await expect(binderSummary(page)).toHaveText(/12 cards · 4 pages/);
});

test("a damaged import file cannot break the app", async ({ page }) => {
  const errors = await openApp(page);
  await importJson(page, "odd.folio.json", {
    folio: 2,
    binder: { title: 42, customCards: "oops", color: "red", size: 7, pages: [["base1-4", { id: 5 }], "junk", []] },
  });
  await expect(binderSummary(page)).toHaveText(/1 card · 4 pages/);
  await expect(page.getByRole("button", { name: /^Charizard, page 1 pocket 1\./ })).toBeVisible();
  // and it still works after a reload, when it comes back from storage
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.getByRole("complementary", { name: "Card library" })).toBeVisible({ timeout: 20_000 });
  expect(errors).toEqual([]);
});

test("a file that is not a binder is refused politely", async ({ page }) => {
  await openApp(page);
  await importJson(page, "notes.json", { hello: "world" });
  await expect(page.getByText("That file isn't a folio binder export.")).toBeVisible();
  await expect(binderSummary(page)).toHaveText(/12 cards/);
});
