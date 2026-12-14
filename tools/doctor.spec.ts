import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const route = (p: Page, hash: string) =>
  p.evaluate((h) => {
    location.hash = h;
  }, hash);
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const desk = "/preview?role=doctor";
const pair = (p: Page) => p.locator(".consult b");
const scenario = (p: Page) => p.getByLabel("Sample conditions");
test("availability, timed and manual breaks respect independent restrictions", async ({
  page: p,
}) => {
  await p.goto(desk);
  await button(p, "Stop bookings").click();
  await button(p, "Mark next in · 043").click();
  await button(p, "Start break").click();
  await p.getByLabel("Break duration").selectOption("10");
  await button(p, "Confirm break").click();
  await expect(pair(p)).toHaveText(["043", "045"]);
  await button(p, "Finish Consultation").click();
  await expect(button(p, "Mark next in · 045")).toBeDisabled();
  await button(p, "+5 min").click();
  await route(p, "assigned");
  await expect(p.locator(".doctor")).toContainText("5 min remaining");
  await button(p, "+5 min").click();
  await expect(button(p, "Resume bookings")).toBeEnabled();
  await button(p, "Start break").click();
  await button(p, "Confirm break").click();
  await button(p, "+30 min").click();
  await expect(button(p, "End break")).toBeEnabled();
  await button(p, "End break").click();
  for (const reason of [
    "full",
    "cutoff",
    "absent",
    "attendance",
    "leave",
    "stale",
    "closed",
    "schedule",
    "inactive",
    "unverified",
  ]) {
    await scenario(p).selectOption(reason);
    await expect(button(p, "Resume bookings")).toBeDisabled();
  }
  await scenario(p).selectOption("open");
  await button(p, "Resume bookings").click();
  await expect(button(p, "Stop bookings")).toBeVisible();
});
test("tomorrow's leave is independently reviewed", async ({ page: p }) => {
  await p.goto(desk + "#schedule");
  await button(p, "Request leave").click();
  await expect(p.locator(".leave")).toContainText("2026-12-14");
  await expect(p.locator(".leave")).toContainText("Bookings paused");
  await button(p, "Withdraw request").click();
  await expect(p.locator(".leave")).toContainText("Withdrawn");
  await expect(p.locator(".leave")).toContainText("Approved");
  await expect(button(p, "Approve")).toHaveCount(0);
});
test("handover, independent documentation, correction history and recommendation", async ({
  page: p,
}) => {
  await p.goto(desk + "#consultation");
  await expect(pair(p)).toHaveText(["042", "043"]);
  for (const id of ["043", "045", "046"])
    await button(p, "Mark next in · " + id).click();
  await button(p, "Finish Consultation").click();
  await expect(pair(p)).toHaveText(["—", "—"]);
  await button(p, "Review · 042").click();
  const note = p.getByLabel("Short note", { exact: true });
  await note.fill("Synthetic review");
  await button(p, "Save note").click();
  await button(p, "Finalize note").click();
  await button(p, "Correct note").click();
  await note.fill("Corrected sample");
  await button(p, "Save correction").click();
  await expect(p.locator(".note")).toContainText("Synthetic review");
  await p.getByLabel("Recommended date").fill("2026-12-22");
  await button(p, "Recommend follow-up").click();
  await route(p, "followups");
  await expect(p.locator(".doctor")).toContainText("2026-12-22");
  await route(p, "overview");
  await expect(p.locator(".doctor")).toContainText("17/30");
  await route(p, "personal");
  await expect(p.locator("main")).not.toContainText("Corrected sample");
});
