// Kleiner Webserver nur für die Tests: liefert die Seite wie GitHub Pages aus.
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".json": "application/json",
};
const PORT = Number(process.env.PORT) || 4173;

http.createServer((req, res) => {
  let file = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (file.endsWith("/")) file += "index.html";
  const full = path.join(ROOT, path.normalize(file));
  if (!full.startsWith(ROOT) || full.includes(`${path.sep}node_modules${path.sep}`) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404);
    return res.end("nicht gefunden");
  }
  res.writeHead(200, { "content-type": TYPES[path.extname(full)] || "application/octet-stream", "cache-control": "no-store" });
  fs.createReadStream(full).pipe(res);
}).listen(PORT, "127.0.0.1", () => console.log(`Testserver: http://127.0.0.1:${PORT}/`));
