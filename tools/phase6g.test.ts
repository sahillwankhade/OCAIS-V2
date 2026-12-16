import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import * as ts from "typescript";
import { expect, it } from "vitest";
import { formats, translate, words } from "../apps/admin/preview/locale";
import { checks, permissions, roles } from "../apps/admin/preview/model";
import { compressedAssets } from "./preview-compression.mjs";

const files = [
  "apps/admin/preview/main.tsx",
  "apps/admin/preview/management.tsx",
  "apps/admin/preview/operations.tsx",
  "apps/admin/preview/reports.tsx",
];

function authoredKeys() {
  const keys = new Set(["IST"]);
  const add = (value: string) =>
    value.split("|").forEach((part) => {
      const key = part.replace(/^[-?]/, "");
      if (key) keys.add(key);
    });
  for (const file of files) {
    const source = ts.createSourceFile(
      file,
      readFileSync(file, "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const visit = (node: ts.Node) => {
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === "t" &&
        node.arguments[0] &&
        ts.isStringLiteralLike(node.arguments[0])
      )
        add(node.arguments[0].text);
      if (
        ts.isJsxAttribute(node) &&
        ["heads", "label", "title"].includes(node.name.getText(source)) &&
        node.initializer &&
        ts.isStringLiteral(node.initializer)
      )
        add(node.initializer.text);
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  return [...keys];
}

it("covers Super Admin copy and dynamic values in both Devanagari catalogs", () => {
  for (const [key, translations] of Object.entries(words)) {
    expect(translations, key).toHaveLength(2);
    for (const value of translations)
      expect(value, key).toMatch(/[\u0900-\u097f]/);
  }
  for (const key of [...authoredKeys(), ...checks, ...roles, ...permissions]) {
    if (key === "IST") continue;
    expect(translate(key, 1), key).not.toBe(key);
    expect(translate(key, 2), key).not.toBe(key);
  }
});

it("formats IST dates, times and currency for each peer locale", () => {
  const instant = Date.parse("2026-12-16T13:53:00Z");
  expect(formats(0).time(instant)).toBe("7:23 PM");
  expect(formats(1).dayLabel("2026-12-16")).toMatch(/[\u0900-\u097f]/);
  expect(formats(2).stamp(instant)).toMatch(/[\u0966-\u096f]/);
  expect(formats(2).stamp(instant)).toContain("IST");
});

it("compresses only eligible public assets and honors gzip refusal", () => {
  const body = Buffer.from("export const value = 1;");
  const send = compressedAssets(
    new Map([
      ["/app.js", body],
      ["/preview", Buffer.from("<main>Public shell</main>")],
    ]),
  );
  const sent: {
    headers: Record<string, string>;
    body?: Buffer | string;
  } = { headers: {} };
  const res = {
    setHeader(name: string, value: string) {
      sent.headers[name] = value;
    },
    end(value: Buffer | string) {
      sent.body = value;
    },
  };
  send(
    { headers: { "accept-encoding": "br, gzip;q=0.8" } },
    res,
    "/app.js",
    body,
  );
  expect(sent.headers).toEqual({
    Vary: "Accept-Encoding",
    "Content-Encoding": "gzip",
  });
  expect(gunzipSync(sent.body!)).toEqual(body);

  sent.headers = {};
  send(
    { headers: { "accept-encoding": "gzip;q=0.0, *;q=1" } },
    res,
    "/app.js",
    body,
  );
  expect(sent.headers).toEqual({ Vary: "Accept-Encoding" });
  expect(sent.body).toBe(body);

  sent.headers = {};
  send(
    { headers: { "accept-encoding": "gzip" } },
    res,
    "/preview",
    "<main>Public shell</main>",
  );
  expect(sent.headers).toEqual({});
  expect(sent.body).toBe("<main>Public shell</main>");
});
