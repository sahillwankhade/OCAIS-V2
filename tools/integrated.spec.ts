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

async function book(p: Page, paid = false) {
  await route(p, "booking");
  await button(p, "P101").click();
  await button(p, "Select").click();
  await p.getByLabel(/Identity, consent/).check();
  if (paid) await button(p, "Paid · ₹20").click();
  else await button(p, "Confirm sample booking").click();
}
test("last place, configured grace, queued break, stop and separate schedules", async ({
  page: p,
}) => {
  await p.goto(base + "admin#settings");
  for (const [name, value] of Object.entries({
    limit: 32,
    duration: 7,
    reserve: 40,
    grace: 8,
    cutoff: 45,
  }))
    await p.locator('input[name="' + name + '"]').fill(String(value));
  await button(p, "Save defaults").click();
  await route(p, "capacity");
  await p.getByLabel("Capacity override").fill("18");
  await p.getByLabel("Session ends").fill("13:00");
  await button(p, "Save schedule").click();
  await expect(p.locator("main")).toContainText(
    "Effective limit 18 · Cutoff 12:15 PM",
  );
  await p.getByLabel("Doctor assignment").selectOption("D03");
  await p.getByLabel("Capacity override").fill("20");
  await button(p, "Save schedule").click();
  await actor(p, "R01");
  await book(p);
  await expect(p.locator(".pass")).toContainText("047");
  await route(p, "queue");
  await expect(p.locator(".shift-status")).toContainText("0/18");
  await button(p, "Call token").click();
  await expect(p.locator("main")).toContainText("10:18 AM");
  await actor(p, "D01");
  await button(p, "Stop bookings").click();
  await button(p, "Start break").click();
  await p.getByLabel("Break duration").selectOption("10");
  await button(p, "Confirm break").click();
  await actor(p, "R01");
  await route(p, "queue");
  await button(p, "Finish Consultation").click();
  await button(p, "+5 min").click();
  await actor(p, "ADM01");
  await expect(p.locator("article").first()).toContainText("5 min remaining");
  await expect(p.locator("article").nth(2)).toContainText("14/20");
  await actor(p, "D01");
  await button(p, "+5 min").click();
  await expect(p.locator("main")).toContainText("10:28 AM");
  await button(p, "Mark next in · 043").click();
  await actor(p, "D03");
  await button(p, "Mark next in · 025").click();
  await actor(p, "ADM01");
  await expect(p.locator(".metrics dd")).toHaveText([
    "43",
    "2",
    "7",
    "0",
    "1",
    "33",
  ]);
  await route(p, "capacity");
  await p.getByLabel("Capacity override").fill("10");
  await button(p, "Save schedule").click();
  await actor(p, "R01");
  await route(p, "visits");
  await p.getByRole("searchbox").fill("P101");
  await button(p, "Upgrade tracking").click();
  await p.getByLabel(/Identity, consent/).check();
  await button(p, "Collect Cash").click();
  await p.getByLabel(/physically/).check();
  await button(p, "Confirm cash & upgrade").click();
  await expect(p.locator(".pass")).toContainText("047");
  await actor(p, "ADM01");
  await expect(p.locator("article").first()).toContainText("18/10");
});
test("future leave and attendance require distinct reviewers", async ({
  page: p,
}) => {
  await p.goto(base + "doctor#schedule");
  await button(p, "Request leave").click();
  await actor(p, "ADM01");
  await route(p, "attendance");
  await button(p, "Approve leave").click();
  await button(p, "Approve correction").click();
  await actor(p, "D01");
  await route(p, "schedule");
  await expect(p.locator(".leave .doctor-line").first()).toContainText(
    "Approved · Bookings paused",
  );
  await actor(p, "R01");
  await route(p, "queue");
  await p
    .getByRole("combobox", { name: "Doctor", exact: true })
    .selectOption("Dr E");
  await expect(p.locator(".shift-status")).toContainText("Admissions open");
  await p.goto("/preview?site=solo&role=doctor#schedule");
  await button(p, "Request leave").click();
  await p.getByLabel("Sample role").selectOption("admin");
  await route(p, "attendance");
  await expect(p.locator("main")).toContainText("External review required");
  await expect(button(p, "Approve leave")).toHaveCount(0);
});
test("Clinic B queues and facility boundaries", async ({ page: p }) => {
  await p.goto("/preview?site=b&role=receptionist#queue");
  await p
    .getByRole("combobox", { name: "Doctor", exact: true })
    .selectOption("Dr B");
  await button(p, "Confirm entry · 010").click();
  await actor(p, "D01");
  await expect(pair(p).first()).toHaveText("012");
  await actor(p, "D02");
  await expect(pair(p).first()).toHaveText("010");
  await p.getByLabel("Sample facility").selectOption("a");
  await expect(pair(p)).toHaveText(["042", "043"]);
});
test("unresolved intent survives context change without creating a second place", async ({
  page: p,
}) => {
  await p.goto(base + "receptionist");
  await book(p, true);
  await button(p, "Pay Online").click();
  await p.keyboard.press("Escape");
  await actor(p, "ADM01");
  await expect(p.locator("article").first()).toContainText("12 left");
  await actor(p, "D02");
  await p.getByLabel("Sample role").selectOption("receptionist");
  await route(p, "booking");
  await expect(p.locator("main")).toContainText(
    "Another desk has an unresolved checkout",
  );
  await expect(button(p, "Resume online")).toHaveCount(0);
  await expect(button(p, "Collect Cash")).toHaveCount(0);
  await actor(p, "D01");
  await button(p, "+1 min").click();
  await actor(p, "R01");
  await route(p, "booking");
  await expect(button(p, "Collect Cash")).toBeDisabled();
  await button(p, "Resume online").click();
  await expect(p.locator("dialog[open]")).toContainText("10:15 AM");
  await p.locator("dialog select").selectOption("verified");
  await button(p, "View sample fulfilment").click();
  await expect(p.locator(".pass")).toContainText("047");
  await actor(p, "ADM01");
  await expect(p.locator("article").first()).toContainText("18/30");
  await expect(p.locator("article").first()).toContainText("12 left");
});

test("final handover closes the clinic and exposes only documentation status at reception", async ({
  page: p,
}) => {
  await p.goto("/preview?role=receptionist&site=solo");
  await book(p);
  await button(p, "Start another booking").click();
  await button(p, "CARD-P103").click();
  await button(p, "Select").click();
  await p.getByLabel(/Identity, consent/).check();
  await button(p, "Paid · ₹20").click();
  await button(p, "Collect Cash").click();
  await p.getByLabel(/physically/).check();
  await button(p, "Confirm Cash & Issue Token").click();
  await route(p, "queue");
  await button(p, "Confirm entry · 001").click();
  const role = p.getByLabel("Sample role");
  await role.selectOption("doctor");
  await button(p, "+5 min").click();
  await button(p, "Mark next in · 002").click();
  await role.selectOption("receptionist");
  await route(p, "queue");
  await button(p, "+5 min").click();
  await button(p, "Finish Consultation").click();
  await role.selectOption("doctor");
  await expect(pair(p)).toHaveText(["—", "—"]);
  await route(p, "consultation");
  for (const token of ["002", "001"]) {
    await button(p, "Review · " + token).click();
    await p.locator("textarea").fill("Private sample " + token);
    await button(p, "Save note").click();
    await button(p, "Finalize note").click();
  }
  await expect(p.locator("main")).toContainText("Pending documentation · 0");
  await role.selectOption("admin");
  await expect(p.locator(".metrics dd")).toHaveText([
    "2",
    "0",
    "0",
    "0",
    "0",
    "2",
  ]);
  await role.selectOption("receptionist");
  await route(p, "visits");
  await expect(p.getByText(/Documentation complete/)).toHaveCount(2);
  await expect(p.locator("main")).not.toContainText("Private sample");
});
test("manual stop survives timed and indefinite break with outstanding call across roles", async ({
  page: p,
}) => {
  await p.goto(base + "doctor");
  await button(p, "Stop bookings").click();
  await button(p, "Finish Consultation").click();
  await button(p, "Call patient").click();
  for (const duration of ["10", ""]) {
    await button(p, "Start break").click();
    if (duration) await p.getByLabel("Break duration").selectOption(duration);
    await button(p, "Confirm break").click();
    await actor(p, "R01");
    await route(p, "queue");
    await expect(button(p, "Confirm entry · 043")).toBeDisabled();
    await button(p, "+5 min").click();
    if (duration) await button(p, "+5 min").click();
    await actor(p, "D01");
    if (!duration) await button(p, "End break").click();
    await expect(button(p, "Resume bookings")).toBeEnabled();
    await expect(pair(p)).toHaveText(["—", "043"]);
  }
  await expect(p.locator("main")).toContainText("10:30 AM");
  await button(p, "Mark next in · 043").click();
  await button(p, "Resume bookings").click();
});

test("Receptionist and Administrator manage the same selected-doctor break state", async ({
  page: p,
}) => {
  await p.goto(base + "receptionist#queue");
  await p.getByLabel("Break scope").selectOption("doctor");
  await p.getByLabel("Break doctor").selectOption("A");
  await button(p, "+30 min").click();
  await button(p, "Start break").click();
  await p.getByLabel("Break duration").selectOption("15");
  await button(p, "Confirm break").click();
  await expect(p.locator(".operation-controls")).toContainText(
    "15 min remaining",
  );
  await actor(p, "D01");
  await expect(p.locator("main")).toContainText("Timed break");
  await expect(pair(p)).toHaveText(["042", "043"]);
  await actor(p, "D03");
  await expect(p.locator("main")).toContainText("Bookings · Open");
  await expect(p.locator("main")).not.toContainText("Timed break");

  await actor(p, "ADM01");
  await route(p, "operations");
  await p.getByLabel("Break scope").selectOption("doctor");
  await p.getByLabel("Break doctor").selectOption("A");
  await button(p, "End break").click();
  await expect(p.locator(".operation-controls")).toContainText(
    "Effective booking availability · Open",
  );
  await p.getByLabel("Break doctor").selectOption("G");
  await button(p, "Start break").click();
  await p.getByLabel("Break duration").selectOption("10");
  await button(p, "Confirm break").click();

  await actor(p, "D03");
  await expect(p.locator("main")).toContainText("Timed break");
  await expect(pair(p)).toHaveText(["024", "025"]);
  await actor(p, "ADM01");
  await route(p, "operations");
  await p.getByLabel("Break doctor").selectOption("G");
  await button(p, "End break").click();
  await expect(p.locator(".operation-controls")).toContainText(
    "Effective booking availability · Open",
  );
});

test("hospital break and hospital booking stop survive independently", async ({
  page: p,
}) => {
  await p.goto(base + "admin#operations");
  await p.getByLabel("Break scope").selectOption("hospital");
  await button(p, "Stop bookings").click();
  await button(p, "Start break").click();
  await p.getByLabel("Break duration").selectOption("10");
  await button(p, "Confirm break").click();
  await expect(p.locator(".operation-controls")).toContainText(
    "10 min remaining",
  );
  await expect(button(p, "Start break")).toHaveCount(0);

  await actor(p, "D01");
  await expect(pair(p)).toHaveText(["042", "043"]);
  await expect(p.locator("main")).toContainText("Timed break");
  await button(p, "+5 min").click();
  await button(p, "+5 min").click();
  await expect(pair(p)).toHaveText(["042", "043"]);
  await expect(p.locator("main")).toContainText("Bookings stopped");
  await actor(p, "D03");
  await expect(pair(p)).toHaveText(["024", "025"]);
  await expect(p.locator("main")).toContainText("Bookings stopped");

  await actor(p, "ADM01");
  await route(p, "operations");
  await p.getByLabel("Break scope").selectOption("hospital");
  await expect(p.locator(".operation-controls")).toContainText(
    "Bookings stopped",
  );
  await button(p, "Resume bookings").click();
  await expect(p.locator(".operation-controls")).toContainText(
    "Effective booking availability · 2 / 3 eligible",
  );
});

test("overlapping breaks, offline controls and hospital boundaries stay independent", async ({
  page: p,
  context,
}) => {
  await p.goto(base + "admin#operations");
  await p.getByLabel("Break scope").selectOption("hospital");
  await button(p, "Start break").click();
  await button(p, "Confirm break").click();
  await p.getByLabel("Break scope").selectOption("doctor");
  await p.getByLabel("Break doctor").selectOption("A");
  await button(p, "Start break").click();
  await p.getByLabel("Break duration").selectOption("10");
  await button(p, "Confirm break").click();
  await expect(p.locator(".operation-controls")).toContainText(
    "Doctor break · 10 min remaining",
  );
  await expect(p.locator(".operation-controls")).toContainText(
    "Hospital break · Indefinite break",
  );

  await p.getByLabel("Break scope").selectOption("hospital");
  await button(p, "End break").click();
  await expect(p.locator(".operation-controls")).toContainText(
    "Doctor break · 10 min remaining",
  );
  await actor(p, "D01");
  await button(p, "+5 min").click();
  await button(p, "+5 min").click();
  await expect(p.locator("main")).toContainText("Bookings · Open");

  await actor(p, "ADM01");
  await route(p, "operations");
  await expect(p.getByLabel("Break scope")).toHaveCount(1);
  await context.setOffline(true);
  await expect(p.getByLabel("Break scope")).toBeDisabled();
  await expect(p.getByLabel("Break doctor")).toBeDisabled();
  await expect(button(p, "Start break")).toBeDisabled();
  await context.setOffline(false);
  await p.getByLabel("Sample facility").selectOption("b");
  await route(p, "operations");
  await expect(p.locator(".operation-controls")).toContainText(
    "Effective booking availability · Calls paused",
  );
  await p.getByLabel("Sample facility").selectOption("a");
  await actor(p, "D01");
  await expect(p.getByLabel("Break scope")).toHaveCount(0);
});

test("operation controls show effective availability and hospital eligibility", async ({
  page: p,
}) => {
  await p.goto(base + "admin#operations");
  const controls = p.locator(".operation-controls");
  await p.getByLabel("Break scope").selectOption("hospital");
  await expect(controls).toContainText(
    "Effective booking availability · 2 / 3 eligible",
  );
  await expect(controls).toContainText("Some assignments can accept bookings.");
  await p.getByLabel("Break scope").selectOption("doctor");
  await p.getByLabel("Break doctor").selectOption("E");
  await expect(controls).toContainText(
    "Effective booking availability · Calls paused",
  );

  await p.getByLabel("Break scope").selectOption("hospital");
  await button(p, "Stop bookings").click();
  await expect(controls).toContainText(
    "Effective booking availability · 0 / 3 eligible",
  );
  await expect(controls).toContainText("No assignments can accept bookings.");
  await button(p, "Resume bookings").click();
  await expect(controls).toContainText(
    "Effective booking availability · 2 / 3 eligible",
  );
  await expect(controls).toContainText("Some assignments can accept bookings.");

  await p.getByLabel("Stale snapshot").check();
  await expect(controls).toContainText(
    "Effective booking availability · Unavailable · read-only",
  );
  await p.getByLabel("Stale snapshot").uncheck();

  await p.goto("/preview?site=solo&role=admin#operations");
  await p.getByLabel("Break scope").selectOption("hospital");
  await expect(p.locator(".operation-controls")).toContainText(
    "Effective booking availability · 1 / 1 eligible",
  );
  await expect(p.locator(".operation-controls")).toContainText(
    "All applicable assignments can accept bookings.",
  );
});

test("overlapping indefinite breaks keep every role estimate unknown until cleared", async ({
  page: p,
}) => {
  await p.goto(base + "admin#operations");
  await p.getByLabel("Break scope").selectOption("hospital");
  await button(p, "Start break").click();
  await button(p, "Confirm break").click();
  await p.getByLabel("Break scope").selectOption("doctor");
  await p.getByLabel("Break doctor").selectOption("A");
  await button(p, "Start break").click();
  await p.getByLabel("Break duration").selectOption("10");
  await button(p, "Confirm break").click();
  await expect(p.locator("article").first()).toContainText("Clearance —");

  await actor(p, "D01");
  await expect(p.locator("main")).toContainText(
    "Estimated queue clearance · —",
  );
  await actor(p, "R01");
  await route(p, "booking");
  await expect(p.locator("main")).toContainText("Sample estimate · —");
  await actor(p, "ADM01");
  await route(p, "operations");
  await p.getByLabel("Break scope").selectOption("hospital");
  await button(p, "End break").click();
  await expect(p.locator("article").first()).not.toContainText("Clearance —");
});
