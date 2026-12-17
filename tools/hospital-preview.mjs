import { compressedAssets } from "./preview-compression.mjs";
import { createServer } from "node:http";
import { build } from "vite";

// No Next routes, developer filesystem server, proxy or authentication runtime.
if (process.env.OCAIS_HOSPITAL_PREVIEW !== "1") {
  console.error(
    "Set OCAIS_HOSPITAL_PREVIEW=1 to enable the local walkthrough.",
  );
  process.exit(1);
}
const output = await build({
  root: "apps/hospital/preview",
  configFile: false,
  envFile: false,
  publicDir: false,
  css: { postcss: { plugins: [] } },
  esbuild: { jsx: "automatic" },
  build: { write: false },
  logLevel: "error",
});
const files = new Map(
  output.output.map((file) => [
    file.fileName === "index.html" ? "/preview" : "/" + file.fileName,
    file.type === "chunk" ? file.code : file.source,
  ]),
);
const send = compressedAssets(files);
const types = { js: "text/javascript", css: "text/css", woff2: "font/woff2" };
const port = 4318;
createServer((req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; connect-src 'none'; frame-ancestors 'none'; form-action 'none'; img-src data:",
  );
  res.setHeader("X-Content-Type-Options", "nosniff");
  const path = req.url.split("?")[0];
  const body = files.get(path);
  if (
    req.method !== "GET" ||
    req.socket.remoteAddress !== "127.0.0.1" ||
    req.headers.host !== "127.0.0.1:" + port ||
    !body
  ) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader(
    "Content-Type",
    path === "/preview"
      ? "text/html; charset=utf-8"
      : (types[path.split(".").pop()] ?? "application/octet-stream"),
  );
  send(req, res, path, body);
}).listen(port, "127.0.0.1", () =>
  console.log("Hospital preview http://127.0.0.1:4318/preview"),
);
