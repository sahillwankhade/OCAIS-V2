import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { copy, formats } from "./copy";

test("all semantic foregrounds meet contrast on their supported surfaces", () => {
  const css = readFileSync(new URL("./styles.css", import.meta.url), "utf8");
  const palette = Object.fromEntries(
    Array.from(css.matchAll(/--([\w-]+):\s*#([0-9a-f]{6})/gi), (m) => [
      m[1],
      m[2],
    ]),
  );
  function luminance(key: string) {
    const rgb = palette[key].match(/../g).map((hex: string) => {
      const x = parseInt(hex, 16) / 255;
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  }
  function contrast(a: string, b: string) {
    const x = luminance(a),
      y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  for (const bg of ["surface", "surface-muted", "canvas"]) {
    for (const fg of [
      "ink",
      "ink-muted",
      "primary",
      "primary-strong",
      "danger",
      "info",
      "success",
      "warning",
    ]) {
      expect(contrast(fg, bg), fg + " on " + bg).toBeGreaterThanOrEqual(4.5);
    }
  }
  expect(contrast("display-bg", "display-token")).toBeGreaterThanOrEqual(4.5);
});
test("catalog parity and hospital-local formatting", () => {
  for (const lang of ["en", "hi", "mr"] as const) {
    expect(Object.values(copy(lang)).every((s) => s.trim())).toBe(true);
    const f = formats(lang, "Asia/Kolkata");
    expect(f.time.resolvedOptions().hour12).toBe(true);
    expect(f.money.format(20)).toContain("₹");
    expect(f.plural.select(3)).toBe("other");
  }
  expect(formats("en", "Asia/Kolkata").time.format(0)).toMatch(/^5:30/);
});
