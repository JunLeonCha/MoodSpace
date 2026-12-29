import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { resolve, sep, extname } from "node:path";
const root = resolve("apps/web/dist/demo/browser");
if (!existsSync(resolve(root, "index.html")))
  throw new Error("Lancez npm run build:demo avant le serveur statique.");
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};
const server = createServer((request, response) => {
  let pathname;
  try {
    pathname = decodeURIComponent(
      new URL(request.url, "http://local").pathname,
    );
  } catch {
    response.writeHead(400).end();
    return;
  }
  if (pathname.startsWith("/api/") || pathname.startsWith("/socket")) {
    response.writeHead(404).end("Cette démonstration ne possède pas d’API.");
    return;
  }
  let file = resolve(root, "." + pathname);
  if (file !== root && !file.startsWith(root + sep)) {
    response.writeHead(403).end();
    return;
  }
  if (!existsSync(file) || !statSync(file).isFile()) {
    if (extname(pathname)) {
      response.writeHead(404).end();
      return;
    }
    file = resolve(root, "index.html");
  }
  response.writeHead(200, {
    "Content-Type": mime[extname(file)] || "application/octet-stream",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  });
  createReadStream(file).pipe(response);
});
server.listen(Number(process.env.DEMO_PORT || 4200), "127.0.0.1", () =>
  console.log(
    `Démo autonome : http://localhost:${process.env.DEMO_PORT || 4200} (fichiers statiques uniquement)`,
  ),
);
const shutdown = () => {
  server.closeAllConnections();
  server.close(() => process.exit(0));
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
