import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
const click = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first().click();
const switchTo = (p: Page, name: string) =>
  p.getByLabel("Simulate operator").selectOption({ label: name });
async function decide(p: Page, result = "Approve") {
  await switchTo(p, "Dev Joshi");
  await click(p, "Approvals");
  await click(p, "Simulate recent authentication");
  await click(p, result);
  await expect(p.getByRole("status")).toContainText(
    result === "Approve" ? "Approved" : "Corrections requested",
  );
  await switchTo(p, "Asha Rao");
}
async function proof(p: Page) {
  await p.getByLabel("Reason").fill("Branch review");
  await p.getByLabel("Evidence reference").fill("SIM-1");
}
test.beforeEach(async ({ page }) => {
  await page.goto("/preview");
  await expect(page.locator("h1")).toHaveText("Overview");
});
test("draft, correction, verification, one identity and separate activation", async ({
  page: p,
}) => {
  test.setTimeout(90000);
  await click(p, "Hospitals");
  await click(p, "Register branch");
  await p.getByLabel("Official name").fill("Hill Clinic");
  await click(p, "Save draft");
  await click(p, "Edit draft");
  await expect(p.getByLabel("Official name")).toHaveValue("Hill Clinic");
  for (let i = 0; i < 6; i++) {
    for (const field of await p
      .locator("article label")
      .filter({ hasText: "*" })
      .all()) {
      const input = field.locator("input");
      if (!(await input.inputValue()))
        await input.fill(
          (await input.getAttribute("type")) === "date"
            ? "2026-01-01"
            : (await input.getAttribute("type")) === "email"
              ? "demo@example.invalid"
              : "Sample",
        );
    }
    await click(p, "Next");
  }
  await proof(p);
  await click(p, "Submit verification");
  await decide(p, "Request corrections");
  await click(p, "Staff oversight");
  await click(p, "Edit draft");
  await p.getByLabel("Official name").fill("Hill Road Clinic");
  for (let i = 0; i < 6; i++) await click(p, "Next");
  await proof(p);
  await click(p, "Submit verification");
  await decide(p);
  await click(p, "Staff oversight");
  await proof(p);
  await click(p, "Activate");
  await expect(p.getByRole("status")).toContainText("Denied");
  for (const action of [
    "Invite Administrator",
    "Request Doctor",
    "Request Receptionist",
    "Confirm Departments",
    "Confirm Schedules",
    "Confirm Configuration",
    "Activate",
  ]) {
    await click(p, "Staff oversight");
    await proof(p);
    await click(p, action);
    await decide(p);
  }
  await click(p, "Staff oversight");
  await expect(p.getByRole("heading", { level: 2 }).first()).toContainText(
    "Active",
  );
});
test("last administrator, independent additional appointment and self denial", async ({
  page: p,
}) => {
  await click(p, "Staff oversight");
  await proof(p);
  await click(p, "Suspend");
  await expect(p.getByRole("status")).toContainText("Denied");
  await p.getByLabel("Verified person").fill("Other");
  await click(p, "Invite Administrator");
  await click(p, "Approvals");
  await click(p, "Simulate recent authentication");
  await click(p, "Approve");
  await expect(p.getByRole("status")).toContainText("Denied");
  await decide(p);
  await click(p, "Staff oversight");
  await expect(p.getByText(/Other · Administrator/)).toBeVisible();
});
test("notification retry and terminal expiry", async ({ page: p }) => {
  await click(p, "Notifications");
  await click(p, "Retry");
  await click(p, "Expire");
  await expect(
    p.getByRole("button", { name: "Retry", exact: true }),
  ).toHaveCount(0);
});
test("support escalation and isolated recovery exercise", async ({
  page: p,
}) => {
  await click(p, "Support");
  await click(p, "Assign to me");
  await click(p, "Escalate");
  await expect(p.locator("article").first()).toContainText("Escalated");
  await click(p, "Maintenance");
  for (const state of [
    "Device disconnected",
    "Hospital connectivity uncertain",
    "Operations unavailable",
    "Reconnecting",
    "Reconciliation pending",
    "Recovery verified",
  ]) {
    await click(p, "Next connectivity state");
    await expect(p.locator("article").first()).toContainText(state);
    await expect(p.locator("article").last()).toContainText(
      "Recovery verified",
    );
  }
});
test("notice review, audience and expiry", async ({ page: p }) => {
  await p.clock.install({ time: new Date("2026-12-10T00:00:00Z") });
  await click(p, "Maintenance");
  await p.getByLabel("Title").fill("Update");
  await p.getByLabel("Message").fill("Short delay");
  await p.getByLabel("Start IST").fill("2026-12-10T05:00");
  await p.getByLabel("Expiry IST").fill("2026-12-10T06:00");
  await click(p, "Save notice");
  await click(p, "Review audience");
  await decide(p);
  await click(p, "Maintenance");
  await expect(p.locator("article").first()).toContainText("Published");
  await p.clock.fastForward(3600000);
  await click(p, "Overview");
  await click(p, "Maintenance");
  await expect(p.locator("article").first()).toContainText("Expired");
});
test("branch cash controls, remittance and exceptional review", async ({
  page: p,
}) => {
  async function branch() {
    await click(p, "Finance");
    await p.getByLabel("Report scope").selectOption({ index: 2 });
    await p.getByLabel("Fictional evidence").fill("SIM");
  }
  for (const action of ["Authorize cash", "Authorize Dr Mira 2"]) {
    await branch();
    await click(p, action);
    await decide(p);
  }
  await branch();
  await click(p, "Record upgrade");
  await p
    .getByRole("row")
    .filter({ hasText: "Cash upgrade" })
    .first()
    .getByText("Reconcile")
    .click();
  await decide(p);
  await branch();
  await click(p, "Request correction");
  await decide(p);
  await branch();
  await click(p, "Complete");
  await decide(p);
});
test("keyboard, navigation and reflow across languages", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 320, height: 800 });
  await p.keyboard.press("Tab");
  await p.keyboard.press("Enter");
  await expect(p.locator("nav")).toBeVisible();
  await click(p, "Hospitals");
  await expect(p.locator("h1")).toBeFocused();
  await p.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  for (const locale of ["हिन्दी", "मराठी"]) {
    await p.locator("header select").first().selectOption({ label: locale });
    for (let i = 0; i < 11; i++) {
      await click(p, "मेनू");
      await p.locator("nav button").nth(i).click();
      expect(
        await p.evaluate(() => document.documentElement.scrollWidth),
        "module " + i,
      ).toBeLessThanOrEqual(320);
    }
  }
});
test("desktop modules and axe", async ({ page: p }) => {
  test.setTimeout(60000);
  await p.evaluate(
    readFileSync(require.resolve("axe-core/axe.min.js"), "utf8"),
  );
  for (let i = 0; i < 11; i++) {
    await p.locator("nav button").nth(i).click();
    if (process.env.OCAIS_CAPTURE)
      await p.screenshot({ path: "docs/phase-6/platform/" + i + ".png" });
    const violations = await p.evaluate(async () =>
      (
        await (
          window as unknown as { axe: typeof import("axe-core") }
        ).axe.run()
      ).violations.map((x) => [x.id, x.nodes[0].target]),
    );
    expect.soft(violations, "module " + i).toEqual([]);
  }
});

test("report operator cannot enter privileged scopes or mutate cash", async ({
  page: p,
}) => {
  await switchTo(p, "Ravi Shah");
  for (const module of [
    "Staff oversight",
    "Audit and security",
    "Maintenance",
    "Account settings",
  ]) {
    await click(p, module);
    await expect(p.locator("main")).toContainText("permission required");
  }
  await click(p, "Finance");
  await p.getByLabel("Report scope").selectOption({ index: 1 });
  await click(p, "Record upgrade");
  await expect(p.getByRole("status")).toContainText("Check branch");
});
test("server refuses wrong host, auth route and POST", async ({ request }) => {
  expect(
    (
      await request.get("/preview", { headers: { Host: "example.invalid" } })
    ).status(),
  ).toBe(404);
  expect((await request.get("/api/auth")).status()).toBe(404);
  expect((await request.post("/preview")).status()).toBe(404);
});
test("operator appointment confers no delegation and permissions require another review", async ({
  page: p,
}) => {
  await click(p, "Account settings");
  await proof(p);
  for (const [key, value] of Object.entries({
    "Full name": "Demo Operator",
    "Business email": "new@example.invalid",
    Designation: "Analyst",
    "Joining date": "2026-01-01",
  }))
    await p.getByLabel(key).fill(value);
  await click(p, "Request appointment");
  await decide(p);
  await click(p, "Account settings");
  const card = p.locator("article").last();
  await expect(card).toContainText("No delegations");
  await card.getByText("Request Reports").click();
  await expect(p.getByRole("status")).toContainText("Enter a reason");
  await proof(p);
  await card.getByText("Request Reports").click();
  await decide(p);
  await switchTo(p, "Demo Operator");
  await click(p, "Finance");
  await expect(
    p.getByText("Report scope", { exact: false }).first(),
  ).toBeVisible();
  await click(p, "Account settings");
  await expect(p.locator("main")).toContainText("permission required");
});
test("empty period, invalid range and separate restricted review", async ({
  page: p,
}) => {
  await p.getByLabel("Period").selectOption("Custom");
  await p.getByLabel("From").fill("2099-01-01");
  await expect(p.getByRole("alert")).toBeVisible();
  await p.getByLabel("Through").fill("2099-01-02");
  await expect(p.getByText("No appointments in this period")).toBeVisible();
  await click(p, "Audit and security");
  await p
    .getByLabel("Incident and minimum field")
    .fill("SIM 23 · masked status");
  await p.getByLabel("Justification").fill("Investigate discrepancy");
  await click(p, "Request restricted review");
  await decide(p);
  await click(p, "Approvals");
  await expect(p.getByText(/No access issued/)).toBeVisible();
});
