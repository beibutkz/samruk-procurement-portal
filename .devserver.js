const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".md": "text/plain" };
const PORT = 8790;

http
  .createServer((req, res) => {
    let p = req.url === "/" ? "/index.html" : req.url;
    p = path.join(ROOT, decodeURIComponent(p.split("?")[0]));
    fs.readFile(p, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      res.writeHead(200, { "Content-Type": TYPES[path.extname(p)] || "application/octet-stream" });
      res.end(data);
    });
  })
  .listen(PORT, () => console.log("dev server listening on " + PORT));
