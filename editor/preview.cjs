// Development-only static server; the installed editor opens entirely offline.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const args = process.argv.slice(2);
const arg = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".woff": "font/woff",
  ".webp": "image/webp",
  ".ico": "image/x-icon"
};
http.createServer((req, res) => {
  let target;
  try {
    target = path.resolve(__dirname, "." + decodeURIComponent(new URL(req.url, "http://localhost").pathname));
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (target === __dirname) target = path.join(target, "index.html");
  if (!target.startsWith(__dirname + path.sep)) {
    res.writeHead(403).end();
    return;
  }
  fs.readFile(target, (err, data) => {
    if (err) {
      res.writeHead(404).end();
      return;
    }
    res.setHeader("Content-Type", types[path.extname(target)] || "application/octet-stream");
    res.end(data);
  });
}).listen(Number(arg("--port", "4173")), arg("--host", "127.0.0.1"));
