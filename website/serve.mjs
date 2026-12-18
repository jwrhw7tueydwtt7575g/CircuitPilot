// Loopback preview with byte ranges for native video seeking.
import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { extname } from "node:path";

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".webm": "video/webm",
  ".vsix": "application/octet-stream",
};

createServer((req, res) => {
  const path = req.url.split("?")[0];
  const name = path === "/" ? "index.html" : path.slice(1);
  const type = types[extname(name)];
  if (
    !["GET", "HEAD"].includes(req.method) ||
    !type ||
    !/^(?:index\.html|app\.js|styles\.css|(?:assets|downloads)\/[\w.-]+)$/.test(
      name,
    )
  ) {
    return res.writeHead(404).end();
  }
  const file = new URL(name, import.meta.url);
  const stat = statSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile()) return res.writeHead(404).end();
  const { size } = stat;
  let start = 0;
  let end = size - 1;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
  res.setHeader("Accept-Ranges", "bytes");
  if (range && (range[1] || range[2])) {
    start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    if (range[1] && range[2]) end = Math.min(end, Number(range[2]));
    if (start > end)
      return res.writeHead(416, { "Content-Range": "bytes */" + size }).end();
    res.statusCode = 206;
    res.setHeader("Content-Range", "bytes " + start + "-" + end + "/" + size);
  }
  res.setHeader("Content-Type", type);
  res.setHeader("Content-Length", end - start + 1);
  if (req.method === "HEAD") return res.end();
  const stream = createReadStream(file, { start, end });
  stream.on("error", () => res.destroy());
  res.on("close", () => stream.destroy());
  stream.pipe(res);
}).listen(4173, "127.0.0.1", () =>
  console.log("http://127.0.0.1:4173/#how-it-works"),
);
