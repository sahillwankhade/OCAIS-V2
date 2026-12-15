import { test, expect } from "@playwright/test";
test("discovery, profile and checkout respect projected availability", async ({
  page: p,
}) => {
  await p.goto("/preview#doctors?case=protected");
  const doctor = p.locator(".doctor-row").first();
  await expect(doctor).toContainText("Walk-in places only");
  await expect(doctor.getByRole("link", { name: "Book Now" })).toBeDisabled();
  await doctor.locator("a").first().click();
  await expect(p.locator(".visit-facts")).toContainText("Walk-in places only");
  await p.goto("/preview#book?case=cutoff");
  const join = p.getByRole("link", { name: /Join Queue/ });
  await expect(join).toBeDisabled();
  await p.getByText("Preview availability states").click();
  for (const name of [
    "Doctor stopped bookings",
    "Doctor on leave",
    "Break · return unknown",
    "Hospital-wide break",
    "Hospital closed",
    "Walk-in places only",
  ]) {
    await p.getByRole("button", { name, exact: true }).click();
    await expect(p.locator(".booking-availability")).toContainText(name);
    await expect(join).toBeDisabled();
  }
  await p.getByRole("button", { name: /Timed break/ }).click();
  await expect(join).toBeDisabled();
  await expect(p.locator(".booking-availability")).toContainText(
    "Timed break · 10 min",
  );
});
test("wait, return behind valid call, disruption and departure are independent of booking", async ({
  page: p,
  context,
}) => {
  await p.setViewportSize({ width: 320, height: 680 });
  await p.goto("/preview#live");
  const mode = p.getByLabel("Queue sample");
  const facts = p.locator(".visit-live-facts"),
    departure = p.locator(".visit-departure output");
  for (const [value, range, time] of [
    ["progress", "13–28 min", "9:43 AM"],
    ["timed", "30–45 min", "10:00 AM"],
    ["indefinite", "Unknown", ""],
    ["overlap", "Unknown", ""],
    ["held", "Unknown", ""],
    ["returned", "10–25 min", ""],
    ["arrived", "20–35 min", ""],
  ]) {
    await mode.selectOption(value);
    await expect(facts).toContainText(range);
    if (time) await expect(departure).toHaveText(time);
    else await expect(departure).toHaveCount(0);
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
  }
  await mode.selectOption("snapshot");
  await context.setOffline(true);
  await expect(departure).toHaveCount(0);
});
