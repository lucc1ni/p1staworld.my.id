// Server statis sederhana untuk website link-in-bio.
// Melayani file di folder ini pada 0.0.0.0 dan port dari env PORT / SERVER_PORT.
// /admin ditangani admin-server.js. File rahasia dan file server tidak pernah dilayani.
import { adminHandler } from "./admin-server.js";
const root = import.meta.dir;
const port = Number(process.env.PORT || process.env.SERVER_PORT || 3000);

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
};

Bun.serve({
  hostname: "0.0.0.0",
  port,
  async fetch(req) {
    const admin = await adminHandler(req);
    if (admin) return admin;

    const url = new URL(req.url);
    let pathname = decodeURIComponent(url.pathname);
    if (pathname.endsWith("/")) pathname += "index.html";
    // Blokir file tersembunyi (.env, .git), file server, dan data internal admin (log, file sementara)
    if (/(^|\/)\./.test(pathname) || /^\/(index|admin-server|admin-media)\.js$/.test(pathname) || /^\/data\/(log|stats)\.json$|^\/data\/tmp\//.test(pathname)) {
      return new Response("Not Found", { status: 404 });
    }

    const filePath = `${root}${pathname}`;
    // Cegah akses di luar folder project
    if (!filePath.startsWith(root)) {
      return new Response("Forbidden", { status: 403 });
    }

    const file = Bun.file(filePath);
    if (await file.exists()) {
      const ext = pathname.slice(pathname.lastIndexOf(".")).toLowerCase();
      return new Response(file, {
        headers: { "Content-Type": types[ext] || "application/octet-stream" },
      });
    }
    return new Response("Not Found", { status: 404 });
  },
});

console.log(`Server berjalan di http://0.0.0.0:${port}`);
