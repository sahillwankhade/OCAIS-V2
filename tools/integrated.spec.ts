import { test, expect, type Page } from "@playwright/test";
const base = "/preview?site=a&role=";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function route(p: Page, id: string) {
  await p.evaluate((x) => (location.hash = x), id);
  await expect(p.locator('nav [aria-current="location"]')).toHaveAttribute(
    "href",
    "#" + id,
  );
}
async function actor(p: Page, id: string) {
  await p.getByLabel("Sample identity").selectOption(id);
  await expect(p.getByLabel("Sample identity")).toHaveValue(id);
}
const pair = (p: Page) => p.locator(".consult b");
const row = (p: Page, token: string) =>
  p.getByRole("row").filter({ hasText: "Token " + token });
test("one branch retains reception handover, elapsed time, assignment scope and restricted notes", async ({
  page: p,
}) => {
  await p.goto(base + "receptionist#queue");
  await button(p, "Confirm entry · 043").click();
  await button(p, "+5 min").click();
  await actor(p, "D01");
  await expect(pair(p)).toHaveText(["043", "045"]);
  await expect(p.locator(".consult")).toContainText("5 min");
  await route(p, "consultation");
  await p
    .getByRole("textbox", { name: "Short note", exact: true })
    .fill("A private note");
  await button(p, "Save note").click();
  await actor(p, "D03");
  await expect(pair(p)).toHaveText(["024", "025"]);
  await route(p, "consultation");
  await expect(p.locator("textarea")).toHaveValue("");
  await button(p, "Mark next in · 025").click();
  await actor(p, "ADM01");
  await expect(p.locator(".metrics dd")).toHaveText([
    "42",
    "2",
    "6",
    "0",
    "1",
    "33",
  ]);
  await expect(p.locator("main")).not.toContainText("A private note");
  await actor(p, "D01");
  await route(p, "consultation");
  await expect(p.locator("textarea")).toHaveValue("A private note");
  await actor(p, "R01");
  await route(p, "queue");
  await expect(row(p, "043")).toBeVisible();
  await expect(p.locator("main")).not.toContainText("A private note");
});
