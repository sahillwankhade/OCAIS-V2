import { gzipSync } from "node:zlib";

// Only prebuilt, public synthetic files. Never compress request-dependent content.
export function compressedAssets(files) {
  const compressed = new Map();
  for (const [path, body] of files) {
    if (path.endsWith(".js") || path.endsWith(".css"))
      compressed.set(path, gzipSync(body));
  }
  return (req, res, path, body) => {
    const gzip = compressed.get(path);
    if (gzip) {
      res.setHeader("Vary", "Accept-Encoding");
      const weights = new Map(
        (req.headers["accept-encoding"] ?? "").split(",").map((part) => {
          const [encoding = "", ...parameters] = part
            .trim()
            .toLowerCase()
            .split(";");
          const quality = parameters.find((parameter) =>
            parameter.trim().startsWith("q="),
          );
          return [
            encoding,
            quality
              ? Number(quality.trim().slice(2))
              : encoding === "*"
                ? 0
                : 1,
          ];
        }),
      );
      const acceptsGzip = (weights.get("gzip") ?? weights.get("*") ?? 0) > 0;
      if (acceptsGzip) {
        res.setHeader("Content-Encoding", "gzip");
        res.end(gzip);
        return;
      }
    }
    res.end(body);
  };
}
