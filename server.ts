/**
 * server.ts
 *
 * Minimal Bun HTTP server that:
 *   1. Serves `public/index.html` for the root route.
 *   2. Serves the bundled JS from `public/bundle.js`.
 *   3. Serves any other static assets from the `public/` directory.
 *
 * Run with: bun run server.ts
 */

const PORT = 3000;
const PUBLIC_DIR = "./public";

/**
 * Look up the MIME type for a file extension so the browser knows how to
 * handle each response.  Covers the types this SPA actually needs.
 */
function mimeType(path: string): string {
  if (path.endsWith(".html")) return "text/html";
  if (path.endsWith(".js")) return "application/javascript";
  if (path.endsWith(".css")) return "text/css";
  if (path.endsWith(".json")) return "application/json";
  if (path.endsWith(".png")) return "image/png";
  if (path.endsWith(".svg")) return "image/svg+xml";
  return "application/octet-stream";
}

Bun.serve({
  port: PORT,

  async fetch(req) {
    const url = new URL(req.url);

    // Default route → index.html (SPA entry point).
    const filePath =
      url.pathname === "/" ? `${PUBLIC_DIR}/index.html` : `${PUBLIC_DIR}${url.pathname}`;

    const file = Bun.file(filePath);

    // Return 404 for missing files.
    if (!(await file.exists())) {
      return new Response("Not Found", { status: 404 });
    }

    return new Response(file, {
      headers: { "Content-Type": mimeType(filePath) },
    });
  },
});

console.log(`🚀  Dev server running at http://localhost:${PORT}`);
