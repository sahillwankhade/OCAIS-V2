import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
const desk = "/preview?role=admin";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const body = (p: Page) => p.locator(".admin-body");
const route = async (p: Page, id: string) => {
  await p.evaluate((h) => {
    location.hash = h;
  }, id);
  await expect(p.locator('nav [aria-current="location"]')).toHaveAttribute(
    "href",
    "#" + id,
  );
};
test("associate an identity, block duplicates, configure a pending professional and retain history", async ({
  page: p,
}) => {
  await p.goto(desk + "#staff");
  await button(p, "Register staff").press("Enter");
  await p.getByLabel(/Associate verified/).check();
  for (const key of [
    "designation",
    "employment",
    "title",
    "specialty",
    "qualifications",
    "registration",
    "authority",
  ])
    await p.locator('[name="' + key + '"]').fill("Sample " + key);
  const id = p.getByLabel("Employee ID");
  await id.fill("d01");
  await button(p, "Create sample invitation").click();
  await expect(p.getByRole("alert")).toContainText("already used");
  await id.fill("A10");
  await button(p, "Create sample invitation").click();
  const card = body(p).locator("section").filter({ hasText: "Sample V · A10" });
  await expect(card).toContainText("Experience and languages required");
  await card.locator("summary").click();
  await card.getByLabel("Experience (years)").fill("8");
  await card.getByLabel("Consultation languages").fill("Marathi");
  await button(p, "Submit profile").click();
  await expect(card).toContainText("Publication restricted");
  await expect(card).not.toContainText("Publication ready");
  await button(p, "Request role review · A10").click();
  await expect(button(p, "Review pending · A10")).toBeDisabled();
  const deskCard = body(p).locator("section").filter({ hasText: "Desk A" });
  await deskCard.getByText("Deactivate", { exact: true }).click();
  await button(p, "Reactivate").click();
  await route(p, "departments");
  await p.getByLabel("Department or specialty").fill("Day care");
  await button(p, "Add department").click();
  await p
    .getByLabel("Sample V · Department")
    .selectOption({ label: "Day care" });
  await route(p, "capacity");
  await p.getByLabel("Doctor assignment").selectOption("A10");
  await expect(body(p)).toContainText("Sample V · Effective limit");
  await route(p, "operations");
  await expect(p.locator("article").filter({ hasText: "A10" })).toContainText(
    "Day care",
  );
  await expect(p.locator("article").filter({ hasText: "D01" })).toContainText(
    "042 / 043",
  );
  await p.getByText(/Change history/).click();
  await expect(p.locator("main")).toContainText("R01 · Deactivated");
});
test("inherit, reduce and reset capacity, resolve conflicts and respect earlier closing", async ({
  page: p,
}) => {
  await p.goto(desk + "#settings");
  await p.getByLabel("Daily capacity").fill("40");
  await p.getByLabel("Closing time").fill("08:30");
  await button(p, "Save defaults").click();
  await expect(p.getByRole("alert")).toBeVisible();
  await p.getByLabel("Closing time").fill("13:00");
  await button(p, "Save defaults").click();
  await route(p, "capacity");
  await expect(body(p)).toContainText("Effective limit 40 · Cutoff 12:00 PM");
  await p.getByLabel("Session ends").fill("16:00");
  const save = button(p, "Save schedule");
  await save.click();
  await expect(p.getByRole("alert")).toContainText("Another hospital");
  await p.getByLabel("Session ends").fill("12:00");
  await p.getByLabel("Second start").fill("11:00");
  await p.getByLabel("Second end").fill("14:00");
  await save.click();
  await expect(p.getByRole("alert")).toContainText("Sessions overlap");
  await p.getByLabel("Second start").fill("13:00");
  await p.getByLabel("Capacity override").fill("10");
  await expect(body(p)).toContainText("Below existing demand");
  p.once("dialog", (d) => d.dismiss());
  await p.getByLabel("Doctor assignment").selectOption("D02");
  await expect(p.getByLabel("Capacity override")).toHaveValue("10");
  await save.click();
  await expect(body(p)).toContainText("Effective limit 10 · Cutoff 11:00 AM");
  await expect(body(p)).toContainText("Existing visits retained");
  await route(p, "overview");
  await expect(p.locator("article").first()).toContainText("17/10");
  await expect(p.locator("article").first()).toContainText(
    "Consultations open",
  );
  await expect(p.locator(".metrics dd").first()).toHaveText("42");
  await route(p, "capacity");
  await button(p, "Use hospital defaults").click();
  await expect(body(p)).toContainText("17/40");
});
test("independent attendance, future leave and read-only operations", async ({
  page: p,
}) => {
  await p.goto(desk + "#attendance");
  for (const action of ["Approve own correction", "Approve own leave"])
    await expect(button(p, action)).toBeDisabled();
  await button(p, "Approve correction").click();
  await expect(body(p)).toContainText("Dr E · Verified present");
  await button(p, "Approve period").click();
  await button(p, "Approve leave").click();
  await expect(button(p, "Reject leave")).toHaveCount(0);
  await route(p, "capacity");
  await expect(body(p)).toContainText("Approved · Bookings suppressed");
  await p.getByLabel("Doctor assignment").selectOption("D02");
  await expect(body(p)).toContainText(
    "Approved · Bookings suppressed for this period",
  );
  await route(p, "operations");
  for (const [key, text] of [
    ["timed", "Timed break"],
    ["indefinite", "manual end"],
    ["stopped", "Bookings stopped"],
    ["absent", "Doctor absent"],
    ["leave", "On leave"],
    ["delay", "Delayed"],
  ]) {
    await p.getByLabel(/Sample condition/).selectOption(key);
    await expect(p.locator("article").first()).toContainText(text);
    await expect(p.locator("article").first()).toContainText("042");
  }
  await expect(body(p).locator("button")).toHaveCount(0);
  await p.reload();
  await route(p, "attendance");
  await button(p, "Reject leave").click();
  await route(p, "capacity");
  await expect(body(p)).toContainText("Recheck eligibility");
});
test("cabin registration, duplicate rejection and independent leases", async ({
  page: p,
}) => {
  await p.goto(desk + "#devices");
  for (let i = 0; i < 2; i++) {
    await p.getByLabel("Cabin number").fill("15");
    await button(p, "Register cabin").click();
  }
  await expect(p.getByText("Cabin already exists")).toBeVisible();
  await expect(body(p).getByText(/Cabin 15 ·/)).toHaveCount(1);
  await p.getByLabel(/Scan ·/).selectOption("revoked");
  await p.getByLabel(/Display ·/).selectOption("offline");
  await expect(body(p)).toContainText("Manual arrival");
  await route(p, "overview");
  await expect(body(p)).toContainText("Scan Revoked");
  await route(p, "devices");
  await expect(p.getByLabel(/Display ·/)).toHaveValue("offline");
  await p.getByText("Manage assignment").nth(1).click();
  await expect(p.getByLabel("Doctor assignment")).toHaveValue("D02");
});
test("scoped aggregate exports, empty period and independent fee review", async ({
  page: p,
}) => {
  await p.goto(desk + "#reports");
  await expect(body(p)).not.toContainText(/₹|S\. A042|note|WI-2026/i);
  for (const format of ["PDF", "Excel", "CSV"]) {
    await button(p, format).click();
    await expect(body(p)).toContainText(format + " · Export preview");
  }
  await p.getByLabel("Report period").selectOption("custom");
  await p.getByLabel("From", { exact: true }).fill("2026-12-15");
  await expect(body(p)).toContainText("No records in range");
  await p.goto(desk + "&sample=finance#reports");
  for (const part of [
    "₹180",
    "Online ₹140",
    "Cash ₹40",
    "Remitted ₹20",
    "Outstanding ₹20",
  ])
    await expect(body(p)).toContainText(part);
  await button(p, "Request reconciliation").click();
  await expect(button(p, "Independent review pending")).toBeDisabled();
  await p.getByLabel("Sample facility").selectOption("b");
  await route(p, "reports");
  await expect(body(p)).not.toContainText(/₹|R01/);
});
test("setup, stale and offline restrictions and context clearing", async ({
  page: p,
  context,
}) => {
  await p.goto(desk + "&sample=setup#overview");
  await expect(p.locator(".metrics dd").first()).toHaveText("0");
  await expect(p.locator("article").first()).not.toContainText("Open");
  await route(p, "settings");
  await p.getByText("Propose profile changes").click();
  await p.getByLabel("Official name").fill("Draft name");
  await button(p, "Submit for platform review").click();
  await expect(body(p)).toContainText("Pending review · Draft name");
  await p.getByLabel("Stale snapshot").check();
  await expect(button(p, "Save defaults")).toBeDisabled();
  await p.getByLabel("Stale snapshot").uncheck();
  await context.setOffline(true);
  await expect(button(p, "Save defaults")).toBeDisabled();
  await context.setOffline(false);
  await route(p, "staff");
  await button(p, "Register staff").click();
  await p.getByLabel("Full name").fill("Private sample");
  await p.getByLabel("Sample role").selectOption("doctor");
  await expect(p.locator(".administrator")).toHaveCount(0);
  await p.getByLabel("Sample role").selectOption("admin");
  await route(p, "staff");
  await button(p, "Register staff").click();
  await expect(p.getByLabel("Full name")).toHaveValue("");
  await route(p, "settings");
  await expect(body(p)).not.toContainText("Draft name");
  await expect(context.cookies()).resolves.toEqual([]);
});
test("all Administrator destinations reflow in three languages and pass axe", async ({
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
    "operations",
    "staff",
    "departments",
    "capacity",
    "attendance",
    "devices",
    "reports",
    "settings",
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
test("desk invitation grants no cash rights and existing assignments stay protected", async ({
  page: p,
}) => {
  await p.goto(desk + "#staff");
  await expect(button(p, "Deactivate").first()).toBeDisabled();
  await button(p, "Register staff").click();
  await body(p)
    .getByRole("combobox", { name: "Role", exact: true })
    .selectOption("desk");
  await p.getByLabel("Full name").fill("Desk A");
  await p.getByLabel("Official email").fill("desk@example.invalid");
  await p.getByLabel("Employee ID").fill("R02");
  await p.getByLabel("Designation").fill("Reception");
  await p.getByLabel("Employment type").fill("Temporary");
  await expect(p.getByLabel("Qualifications")).toHaveCount(0);
  await button(p, "Create sample invitation").dblclick();
  await expect(
    body(p).getByRole("heading", { name: /Desk A · R02/ }),
  ).toHaveCount(1);
  await expect(
    body(p).getByRole("heading", { name: /Desk A · R01/ }),
  ).toHaveCount(1);
  await expect(body(p)).not.toContainText("Collect Cash");
  await route(p, "departments");
  await expect(button(p, "Deactivate").first()).toBeDisabled();
  await expect(p.getByLabel("Dr A · Department")).toBeDisabled();
});
test("day exceptions, temporary closure and manual stop remain independent", async ({
  page: p,
}) => {
  await p.goto(desk + "#operations");
  await p.getByLabel(/Sample condition/).selectOption("stopped");
  await route(p, "settings");
  await p.getByLabel("Temporarily closed").check();
  await button(p, "Save defaults").click();
  await route(p, "overview");
  await expect(p.locator("article").first()).not.toContainText(
    "Consultations open",
  );
  await route(p, "settings");
  await p.getByLabel("Temporarily closed").uncheck();
  await button(p, "Save defaults").click();
  await route(p, "capacity");
  await expect(body(p)).toContainText("Bookings stopped");
  await p.getByLabel("Day off").fill("2026-12-13");
  await button(p, "Save schedule").click();
  await route(p, "attendance");
  await expect(body(p)).toContainText("Dr A · Outside schedule");
});
