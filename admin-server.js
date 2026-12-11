// Panel admin: login, dashboard, unggah foto galeri, dan data website (tautan + deskripsi foto).
// Dipanggil dari index.js lewat adminHandler(req). Semua pengaturan ada di CONFIG.
// Kredensial dibaca dari .env: ADMIN_USER dan ADMIN_PASSWORD.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, unlink } from "node:fs/promises";

const root = import.meta.dir;

// ===== PENGATURAN (ubah di sini) =====
const CONFIG = {
  sesiMenit: 720,                 // lama login aktif (menit), 720 = 12 jam
  maksGagal: 5,                   // salah password berapa kali sebelum login dikunci
  kunciMenit: 15,                 // lama kunci setelah salah berkali-kali
  maksUploadMB: 8,                // ukuran maksimal satu foto
  folderUpload: "galeri-user",    // foto yang diunggah lewat dashboard
  fileData: "data/site.json",     // tautan dan daftar foto galeri tambahan
  tipeUpload: {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
  },
  linkDikenal: ["instagram", "facebook", "threads", "email"],
};
// =====================================

const sesi = new Map();          // token -> waktu habis (ms)
let gagalHitung = 0;
let kunciSampai = 0;

const HEADER_AMAN = {
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
};

const HALAMAN = {
  "/admin": ["admin/index.html", "text/html; charset=utf-8"],
  "/admin/": ["admin/index.html", "text/html; charset=utf-8"],
  "/admin/admin.js": ["admin/admin.js", "application/javascript; charset=utf-8"],
  "/admin/admin.css": ["admin/admin.css", "text/css; charset=utf-8"],
};

function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...HEADER_AMAN, ...extra },
  });
}

function berkas(rel, type) {
  return new Response(Bun.file(`${root}/${rel}`), {
    headers: { "Content-Type": type, "Cache-Control": "no-store", ...HEADER_AMAN },
  });
}

function kredensial() {
  return { user: process.env.ADMIN_USER || "", pass: process.env.ADMIN_PASSWORD || "" };
}

// Bandingkan lewat hash supaya panjang dan isi tidak bocor lewat waktu
function sama(a, b) {
  const h = (s) => createHash("sha256").update(String(s)).digest();
  return timingSafeEqual(h(a), h(b));
}

function tokenDariCookie(req) {
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)admin_session=([a-f0-9]{64})/);
  return m ? m[1] : null;
}

function sudahLogin(req) {
  const t = tokenDariCookie(req);
  if (!t) return false;
  const habis = sesi.get(t);
  if (!habis) return false;
  if (Date.now() > habis) {
    sesi.delete(t);
    return false;
  }
  return true;
}

async function bacaSite() {
  try {
    const data = await Bun.file(`${root}/${CONFIG.fileData}`).json();
    return {
      links: data.links && typeof data.links === "object" ? data.links : {},
      gallery: Array.isArray(data.gallery) ? data.gallery : [],
    };
  } catch {
    return { links: {}, gallery: [] };
  }
}

async function tulisSite(data) {
  await mkdir(`${root}/data`, { recursive: true });
  await Bun.write(`${root}/${CONFIG.fileData}`, JSON.stringify(data, null, 2));
}

async function login(req) {
  if (Date.now() < kunciSampai) {
    const sisa = Math.ceil((kunciSampai - Date.now()) / 60000);
    return json({ error: `Terlalu sering salah. Coba lagi ${sisa} menit lagi.` }, 429);
  }
  let body;
  try { body = await req.json(); } catch { return json({ error: "Data tidak valid" }, 400); }
  const k = kredensial();
  const cocok = sama(body.user ?? "", k.user) && sama(body.pass ?? "", k.pass);
  if (!cocok) {
    gagalHitung++;
    if (gagalHitung >= CONFIG.maksGagal) {
      kunciSampai = Date.now() + CONFIG.kunciMenit * 60000;
      gagalHitung = 0;
    }
    return json({ error: "User atau password salah" }, 401);
  }
  gagalHitung = 0;
  const token = randomBytes(32).toString("hex");
  sesi.set(token, Date.now() + CONFIG.sesiMenit * 60000);
  return json({ ok: true }, 200, {
    "Set-Cookie": `admin_session=${token}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${CONFIG.sesiMenit * 60}`,
  });
}

function logout(req) {
  const t = tokenDariCookie(req);
  if (t) sesi.delete(t);
  return json({ ok: true }, 200, {
    "Set-Cookie": "admin_session=; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=0",
  });
}

async function simpanSite(req) {
  let body;
  try { body = await req.json(); } catch { return json({ error: "Data tidak valid" }, 400); }
  const lama = await bacaSite();

  const links = {};
  for (const k of CONFIG.linkDikenal) {
    const v = String(body.links?.[k] ?? "").trim();
    if (v && !/^(https?:\/\/|mailto:)\S{1,300}$/i.test(v)) {
      return json({ error: `Tautan ${k} harus diawali https:// atau mailto:` }, 400);
    }
    links[k] = v;
  }

  const captionBaru = new Map(
    (Array.isArray(body.gallery) ? body.gallery : [])
      .filter((x) => x && typeof x.file === "string")
      .map((x) => [x.file, String(x.caption ?? "").trim().slice(0, 300)])
  );
  const gallery = lama.gallery.map((g) => ({
    file: g.file,
    caption: captionBaru.has(g.file) ? captionBaru.get(g.file) : g.caption || "",
  }));

  await tulisSite({ links, gallery });
  return json({ ok: true });
}

async function unggah(req) {
  let form;
  try { form = await req.formData(); } catch { return json({ error: "Upload tidak valid" }, 400); }
  const file = form.get("file");
  if (!(file instanceof File)) return json({ error: "Pilih foto dulu" }, 400);

  const ext = file.name.includes(".") ? file.name.slice(file.name.lastIndexOf(".")).toLowerCase() : "";
  if (!CONFIG.tipeUpload[ext]) return json({ error: "Format harus JPG, PNG, WEBP, atau GIF" }, 415);
  if (file.size > CONFIG.maksUploadMB * 1024 * 1024) {
    return json({ error: `Ukuran maksimal ${CONFIG.maksUploadMB} MB` }, 413);
  }

  const nama = `${Date.now()}-${randomBytes(4).toString("hex")}${ext}`;
  const rel = `${CONFIG.folderUpload}/${nama}`;
  await mkdir(`${root}/${CONFIG.folderUpload}`, { recursive: true });
  await Bun.write(`${root}/${rel}`, file);

  const site = await bacaSite();
  site.gallery.push({ file: rel, caption: String(form.get("caption") ?? "").trim().slice(0, 300) });
  await tulisSite(site);
  return json({ ok: true, file: rel });
}

async function hapusFoto(req) {
  let body;
  try { body = await req.json(); } catch { return json({ error: "Data tidak valid" }, 400); }
  const site = await bacaSite();
  const item = site.gallery.find((g) => g.file === body.file);
  if (!item) return json({ error: "Foto tidak ditemukan" }, 404);
  site.gallery = site.gallery.filter((g) => g !== item);
  await tulisSite(site);
  if (item.file.startsWith(`${CONFIG.folderUpload}/`)) {
    await unlink(`${root}/${item.file}`).catch(() => {});
  }
  return json({ ok: true });
}

// Dipanggil dari index.js untuk setiap request. Mengembalikan null jika bukan urusan admin.
export async function adminHandler(req) {
  const p = new URL(req.url).pathname;
  if (!p.startsWith("/admin")) return null;

  if (HALAMAN[p]) return berkas(...HALAMAN[p]);
  if (!p.startsWith("/admin/api/")) return null;

  const k = kredensial();
  if (!k.user || !k.pass) {
    return json({ error: "Admin belum diatur. Isi ADMIN_USER dan ADMIN_PASSWORD di .env." }, 503);
  }

  const aksi = p.slice("/admin/api/".length);
  if (aksi === "login" && req.method === "POST") return login(req);
  if (aksi === "logout" && req.method === "POST") return logout(req);
  if (aksi === "me" && req.method === "GET") {
    return sudahLogin(req) ? json({ ok: true }) : json({ error: "Belum login" }, 401);
  }

  if (!sudahLogin(req)) return json({ error: "Belum login" }, 401);

  if (aksi === "site" && req.method === "GET") return json(await bacaSite());
  if (aksi === "site" && req.method === "PUT") return simpanSite(req);
  if (aksi === "upload" && req.method === "POST") return unggah(req);
  if (aksi === "delete" && req.method === "POST") return hapusFoto(req);
  return json({ error: "Tidak ditemukan" }, 404);
}
