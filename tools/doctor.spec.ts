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
  const note = p.getByRole("textbox", { name: "Short note", exact: true });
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
test("both roles serve the same return order and preserve a valid call", async ({
  page: p,
}) => {
  for (const doctor of [true, false]) {
    await p.goto(
      doctor ? desk + "#assigned" : "/preview?role=receptionist#queue",
    );
    const current = doctor
      ? pair(p)
      : p.locator(".metrics dd:nth-of-type(1)").first();
    const row = (id: string) =>
      doctor
        ? p.locator('[data-token="' + id + '"]')
        : p.getByRole("row").filter({ hasText: "Token " + id });
    const hold = async (id: string) => {
      await row(id).getByRole("button", { name: "Hold", exact: true }).click();
      await button(p, "Verified absence").click();
    };
    const verify = async (id: string, recall = false) => {
      await button(
        p,
        (recall ? "Verify & recall" : "Unhold") + " · " + id,
      ).click();
      if (!doctor) await p.getByRole("dialog").getByRole("checkbox").check();
      await button(
        p,
        doctor
          ? "Confirm present and ready"
          : recall
            ? "Confirm verified recall"
            : "Confirm return",
      ).click();
    };
    const enter = async (id: string) => {
      await button(
        p,
        (doctor ? "Mark next in" : "Confirm entry") + " · " + id,
      ).click();
      await expect(current.first()).toHaveText(id);
    };
    await hold("043");
    await hold("045");
    await button(p, doctor ? "Call patient" : "Call token").click();
    await verify("045");
    await verify("043");
    await enter("046");
    await button(p, "+1 min").click();
    await hold("045");
    await expect(row("045")).toContainText("10:40 AM");
    await verify("045");
    await verify("040", true);
    for (const id of ["043", "045", "040"]) await enter(id);
    await button(p, "Finish Consultation").click();
    await expect(current.first()).toHaveText("—");
    if (doctor)
      await expect(p.locator("main")).not.toContainText(/₹|Cash|UPI|Dr G/);
    else
      await expect(p.locator("main")).not.toContainText(/Short note|Allergies/);
  }
});
test("offline, filtering, call expiry, protected holds and role isolation", async ({
  page: p,
  context,
}) => {
  await p.goto(desk + "#assigned");
  await button(p, "Call patient").click();
  await expect(p.locator('[data-token="043"] button')).toHaveCount(0);
  await button(p, "+5 min").click();
  await expect(button(p, "Verify & recall · 043")).toBeEnabled();
  await route(p, "visits");
  await p.getByRole("searchbox").fill("046");
  await expect(p.locator("main")).not.toContainText("Token 045");
  await route(p, "assigned");
  await expect(pair(p)).toHaveText(["042", "045"]);
  await p.locator('[data-token="045"] button').click();
  await button(p, "Verified absence").click();
  await context.setOffline(true);
  await expect(button(p, "Unhold · 045")).toBeDisabled();
  await context.setOffline(false);
  await button(p, "+30 min").click();
  await expect(p.locator('[data-token="045"]')).toContainText(
    "review required",
  );
  await p.getByLabel("Sample identity").selectOption("R01");
  await p.getByLabel("Sample identity").selectOption("D01");
  await expect(pair(p)).toHaveText(["042", "046"]);
  await route(p, "assigned");
  await expect(button(p, "Verify & recall · 043")).toBeEnabled();
  await expect(p.locator('[data-token="045"]')).toContainText(
    "review required",
  );
  await p.reload();
  await expect(pair(p)).toHaveText(["042", "043"]);
});
test("all Doctor destinations reflow in three languages and pass axe", async ({
  page: p,
}) => {
  test.setTimeout(90000);
  await p.goto(desk);
  await p.evaluate(
    await readFile(
      createRequire(process.cwd() + "/package.json").resolve(
        "axe-core/axe.min.js",
      ),
      "utf8",
    ),
  );
  for (const id of [
    "overview",
    "assigned",
    "consultation",
    "schedule",
    "visits",
    "personal",
    "profile",
    "followups",
  ]) {
    await route(p, id);
    await expect(p.locator('nav [aria-current="location"]')).toHaveAttribute(
      "href",
      "#" + id,
    );
    for (const lang of ["en", "mr", "hi"]) {
      await p.locator("header select").selectOption(lang);
      await p.setViewportSize({ width: 320, height: 800 });
      const clipped = await p.evaluate(async () => {
        document.documentElement.style.fontSize = "200%";
        await document.fonts.ready;
        return [
          ...document.querySelectorAll("html,button,a,textarea,select,dd,h2"),
        ]
          .filter((x) => x.clientWidth && x.scrollWidth > x.clientWidth + 2)
          .map((x) => x.textContent?.slice(0, 15));
      });
      expect.soft(clipped, id + lang).toEqual([]);
    }
    await p.evaluate(() => (document.documentElement.style.fontSize = ""));
    await p.setViewportSize({ width: 1280, height: 900 });
    await p.locator("header select").selectOption("en");
    const issues = await p.evaluate(async () =>
      (
        await (
          window as typeof window & { axe: typeof import("axe-core") }
        ).axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
          },
        })
      ).violations.map((x) => [x.id, x.nodes[0].target]),
    );
    expect.soft(issues, id).toEqual([]);
  }
});
test("keyboard dismissal, custom break and reversed returns at double text", async ({
  page: p,
}) => {
  await p.goto(desk + "#assigned");
  await p.setViewportSize({ width: 320, height: 800 });
  await p.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  const start = button(p, "Start break");
  await start.focus();
  await p.keyboard.press("Enter");
  await expect(p.getByRole("dialog")).toBeVisible();
  await p.keyboard.press("Escape");
  await expect(start).toBeFocused();
  await start.click();
  await p.getByLabel("Break duration").selectOption("custom");
  await p.getByLabel("Minutes", { exact: true }).fill("6");
  await button(p, "Confirm break").click();
  await button(p, "Finish Consultation").click();
  await button(p, "+5 min").click();
  await expect(button(p, "Mark next in · 043")).toBeDisabled();
  await scenario(p).selectOption("absent");
  await button(p, "+1 min").click();
  await expect(button(p, "Mark next in · 043")).toBeDisabled();
  await scenario(p).selectOption("open");
  await expect(button(p, "Mark next in · 043")).toBeEnabled();
  for (const token of ["043", "045"]) {
    await p.locator('[data-token="' + token + '"] button').click();
    await button(p, "Verified absence").click();
  }
  for (const token of ["043", "045"]) {
    await button(p, "Unhold · " + token).click();
    await button(p, "Confirm present and ready").click();
  }
  await expect(pair(p)).toHaveText(["—", "043"]);
  await button(p, "Call patient").click();
  await button(p, "+1 min").click();
  await p.getByRole("button", { name: /Advance sample clock/ }).click();
  await expect(button(p, "Verify & recall · 043")).toBeEnabled();
  await expect(pair(p)).toHaveText(["—", "045"]);
});
test("cabin shortcuts, draft isolation and last known state", async ({
  page: p,
  context,
}) => {
  await p.goto(desk);
  await button(p, "Hold").click();
  await button(p, "Cancel").click();
  await route(p, "consultation");
  await p.locator("textarea").fill("Private draft");
  await button(p, "Hold").click();
  await button(p, "Verified absence").click();
  await button(p, "Mark next in · 045").click();
  await expect(p.locator("textarea")).toHaveValue("");
  await route(p, "assigned");
  await button(p, "Unhold · 043").click();
  await button(p, "Confirm present and ready").click();
  await button(p, "+30 min").click();
  await expect(p.locator('[data-token="043"]')).not.toContainText("Expired");
  await route(p, "consultation");
  await button(p, "Review · 042").click();
  await expect(p.locator("textarea")).toHaveValue("Private draft");
  await context.setOffline(true);
  await expect(p.locator(".doctor")).toContainText("Last known");
  await expect(button(p, "Finish Consultation")).toBeDisabled();
  await context.setOffline(false);
  await scenario(p).selectOption("stale");
  await expect(p.locator(".doctor")).toContainText("Last known");
});
test("hospital pauses preserve outstanding call grace", async ({ page: p }) => {
  for (const reason of ["absent", "closed", "10", ""]) {
    await p.goto(desk + "&test=" + reason + "#assigned");
    await button(p, "Call patient").click();
    await button(p, "+1 min").click();
    if (["absent", "closed"].includes(reason))
      await scenario(p).selectOption(reason);
    else {
      await button(p, "Start break").click();
      await p.getByLabel("Break duration").selectOption(reason);
      await button(p, "Confirm break").click();
      await button(p, "Finish Consultation").click();
    }
    await button(p, "+5 min").click();
    await expect(p.locator('[data-token="043"]')).toContainText("Called");
    if (["absent", "closed"].includes(reason))
      await scenario(p).selectOption("open");
    else await button(p, "End break").click();
    await expect(p.locator('[data-token="043"]')).toContainText("4 min");
    await button(p, "+5 min").click();
    await expect(button(p, "Verify & recall · 043")).toBeEnabled();
  }
});
