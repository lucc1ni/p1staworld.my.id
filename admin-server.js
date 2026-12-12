// Panel admin: login, dashboard, unggah foto dan video (dikompres otomatis), data website,
// jadwal tayang, statistik, riwayat aksi, dan backup. Dipanggil dari index.js lewat adminHandler(req).
// Semua pengaturan ada di CONFIG. Kredensial dibaca dari .env: ADMIN_USER dan ADMIN_PASSWORD.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, unlink } from "node:fs/promises";
import { kompresFoto, kompresVideo } from "./admin-media.js";

const root = import.meta.dir;

// ===== PENGATURAN (ubah di sini) =====
const CONFIG = {
  sesiMenit: 720,                 // lama login aktif (menit), 720 = 12 jam
  maksGagal: 5,                   // salah password berapa kali sebelum login dikunci
  kunciMenit: 15,                 // lama kunci setelah salah berkali-kali
  maksUploadMB: 100,              // ukuran file mentah sebelum dikompres
  folderUpload: "galeri-user",    // foto hasil unggahan
  folderVideo: "media-user",      // video hasil unggahan (sudah dikompres)
  fileData: "data/site.json",     // tautan, galeri, video, dan status tayang
  fileLog: "data/log.json",       // riwayat aksi admin
  fileStats: "data/stats.json",   // statistik kunjungan dan klik per hari
  logMaks: 200,                   // jumlah riwayat yang disimpan
  statsHari: 90,                  // statistik disimpan berapa hari
  fileHalaman: "index.html",      // tempat galeri bawaan ditulis
  tipeUpload: {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
  },
  tipeVideo: { ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime" },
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

// Antrean tulis supaya dua catatan yang datang bersamaan tidak saling menimpa
let antrean = Promise.resolve();
function kunci(fn) {
  const hasil = antrean.then(fn, fn);
  antrean = hasil.catch(() => {});
  return hasil;
}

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

// Tanggal mulai tayang: harus bisa dibaca, disimpan sebagai ISO. Kosong berarti langsung tayang.
function validMulai(v) {
  const t = Date.parse(v);
  return v && !Number.isNaN(t) ? new Date(t).toISOString() : "";
}

async function catat(aksi, detail) {
  return kunci(async () => {
    const lama = await Bun.file(`${root}/${CONFIG.fileLog}`).json().catch(() => []);
    lama.unshift({ waktu: new Date().toISOString(), aksi, detail: String(detail).slice(0, 300) });
    await mkdir(`${root}/data`, { recursive: true });
    await Bun.write(`${root}/${CONFIG.fileLog}`, JSON.stringify(lama.slice(0, CONFIG.logMaks), null, 2));
  });
}

async function bacaSite() {
  try {
    const data = await Bun.file(`${root}/${CONFIG.fileData}`).json();
    return {
      links: data.links && typeof data.links === "object" ? data.links : {},
      gallery: Array.isArray(data.gallery) ? data.gallery : [],
      videos: Array.isArray(data.videos) ? data.videos : [],
      bawaan: data.bawaan && typeof data.bawaan === "object" ? data.bawaan : {},
    };
  } catch {
    return { links: {}, gallery: [], videos: [], bawaan: {} };
  }
}

async function tulisSite(data) {
  await mkdir(`${root}/data`, { recursive: true });
  await Bun.write(`${root}/${CONFIG.fileData}`, JSON.stringify(data, null, 2));
}

// Daftar foto bawaan: semua <img> di dalam <div class="gallery"> pada index.html (tanpa duplikat)
async function daftarBawaan() {
  const html = await Bun.file(`${root}/${CONFIG.fileHalaman}`).text().catch(() => "");
  const m = html.match(/<div class="gallery"[\s\S]*?<\/div>/);
  if (!m) return [];
  const file = [...m[0].matchAll(/<img[^>]+src="([^"]+)"/g)].map((x) => decodeURIComponent(x[1]));
  return [...new Set(file)];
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
    await catat("login gagal", `percobaan ke-${gagalHitung}`);
    if (gagalHitung >= CONFIG.maksGagal) {
      kunciSampai = Date.now() + CONFIG.kunciMenit * 60000;
      gagalHitung = 0;
    }
    return json({ error: "User atau password salah" }, 401);
  }
  gagalHitung = 0;
  const token = randomBytes(32).toString("hex");
  sesi.set(token, Date.now() + CONFIG.sesiMenit * 60000);
  await catat("login", "berhasil");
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

// Gabungkan isi baru dari dashboard ke daftar lama. Hanya file yang sudah ada yang bisa diubah.
function gabungItem(lama, baru) {
  const peta = new Map(
    (Array.isArray(baru) ? baru : []).filter((x) => x && typeof x.file === "string").map((x) => [x.file, x])
  );
  return lama.map((g) => {
    const b = peta.get(g.file);
    if (!b) return g;
    return {
      file: g.file,
      caption: String(b.caption ?? g.caption ?? "").trim().slice(0, 300),
      tayang: b.tayang !== false,
      mulai: validMulai(b.mulai),
    };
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

  // Foto bawaan: hanya file yang memang ada di index.html yang boleh diatur
  let bawaan = lama.bawaan;
  if (body.bawaan && typeof body.bawaan === "object") {
    bawaan = {};
    for (const file of await daftarBawaan()) {
      const b = body.bawaan[file];
      if (!b) continue;
      const item = { tayang: b.tayang !== false, mulai: validMulai(b.mulai) };
      if (!item.tayang || item.mulai) bawaan[file] = item;
    }
  }

  await tulisSite({
    links,
    gallery: gabungItem(lama.gallery, body.gallery),
    videos: gabungItem(lama.videos, body.videos),
    bawaan,
  });
  await catat("simpan", "tautan, galeri, video, dan status tayang");
  return json({ ok: true });
}

async function unggah(req) {
  let form;
  try { form = await req.formData(); } catch { return json({ error: "Upload tidak valid" }, 400); }
  const file = form.get("file");
  if (!(file instanceof File)) return json({ error: "Pilih file dulu" }, 400);

  const ext = file.name.includes(".") ? file.name.slice(file.name.lastIndexOf(".")).toLowerCase() : "";
  const adalahVideo = !!CONFIG.tipeVideo[ext];
  if (!adalahVideo && !CONFIG.tipeUpload[ext]) {
    return json({ error: "Format harus JPG, PNG, WEBP, GIF, MP4, WEBM, atau MOV" }, 415);
  }
  if (file.size > CONFIG.maksUploadMB * 1024 * 1024) {
    return json({ error: `Ukuran maksimal ${CONFIG.maksUploadMB} MB` }, 413);
  }

  const id = `${Date.now()}-${randomBytes(4).toString("hex")}`;
  const folder = adalahVideo ? CONFIG.folderVideo : CONFIG.folderUpload;
  await mkdir(`${root}/${folder}`, { recursive: true });
  await mkdir(`${root}/data/tmp`, { recursive: true });
  const mentah = `${root}/data/tmp/${id}${ext}`;
  await Bun.write(mentah, file);

  try {
    const hasil = adalahVideo
      ? await kompresVideo(mentah, `${root}/${folder}/${id}`)
      : await kompresFoto(mentah, `${root}/${folder}/${id}`);
    const rel = hasil.path.slice(root.length + 1);
    const caption = String(form.get("caption") ?? "").trim().slice(0, 300);
    const site = await bacaSite();
    const item = { file: rel, caption, tayang: true, mulai: "" };
    if (adalahVideo) site.videos.push(item);
    else site.gallery.push(item);
    await tulisSite(site);
    await catat("upload", `${adalahVideo ? "video" : "foto"} ${rel} (${Math.round(hasil.size / 1024)} KB)`);
    return json({ ok: true, file: rel, size: hasil.size });
  } catch (err) {
    return json({ error: err.message }, 422);
  } finally {
    await unlink(mentah).catch(() => {});
  }
}

// Hapus foto unggahan dari daftar dan dari disk. Foto bawaan tidak bisa dihapus, hanya disembunyikan.
async function hapusFoto(req) {
  let body;
  try { body = await req.json(); } catch { return json({ error: "Data tidak valid" }, 400); }
  const site = await bacaSite();
  const kelompok = site.gallery.some((g) => g.file === body.file)
    ? "gallery"
    : site.videos.some((v) => v.file === body.file) ? "videos" : null;
  if (!kelompok) return json({ error: "Foto tidak ditemukan" }, 404);

  site[kelompok] = site[kelompok].filter((g) => g.file !== body.file);
  await tulisSite(site);
  if (body.file.startsWith(`${CONFIG.folderUpload}/`) || body.file.startsWith(`${CONFIG.folderVideo}/`)) {
    await unlink(`${root}/${body.file}`).catch(() => {});
  }
  await catat("hapus", body.file);
  return json({ ok: true });
}

// Zip berisi data/site.json, foto, dan video. Dibuat sementara lalu dikirim sebagai unduhan.
async function backup() {
  await mkdir(`${root}/data/tmp`, { recursive: true });
  const nama = `backup-${new Date().toISOString().slice(0, 10)}.zip`;
  const tmp = `${root}/data/tmp/${Date.now()}-${nama}`;
  const proc = Bun.spawn(["zip", "-r", "-q", tmp, CONFIG.fileData, CONFIG.folderUpload, CONFIG.folderVideo], {
    cwd: root, stdout: "ignore", stderr: "pipe",
  });
  const kode = await proc.exited;
  if (kode !== 0) {
    await unlink(tmp).catch(() => {});
    return json({ error: "Backup gagal dibuat" }, 500);
  }
  const bytes = await Bun.file(tmp).arrayBuffer();
  await unlink(tmp).catch(() => {});
  await catat("backup", nama);
  return new Response(bytes, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${nama}"`,
      "Cache-Control": "no-store",
      ...HEADER_AMAN,
    },
  });
}

// Statistik: satu entri per hari (UTC) berisi jumlah kunjungan dan klik per tautan
async function bacaStats() {
  return Bun.file(`${root}/${CONFIG.fileStats}`).json().catch(() => ({ harian: {} }));
}

async function catatStat(ubah) {
  return kunci(async () => {
    const s = await bacaStats();
    const hari = new Date().toISOString().slice(0, 10);
    s.harian ??= {};
    s.harian[hari] ??= { kunjungan: 0, klik: {} };
    ubah(s.harian[hari]);
    const urut = Object.keys(s.harian).sort();
    for (const k of urut.slice(0, Math.max(0, urut.length - CONFIG.statsHari))) delete s.harian[k];
    await mkdir(`${root}/data`, { recursive: true });
    await Bun.write(`${root}/${CONFIG.fileStats}`, JSON.stringify(s));
  });
}

// Dipanggil dari index.js untuk setiap request. Mengembalikan null jika bukan urusan admin.
export async function adminHandler(req) {
  const p = new URL(req.url).pathname;

  // Pencatatan dari website pengunjung (publik, tanpa login)
  if (p === "/stat/kunjungan" && req.method === "POST") {
    await catatStat((h) => { h.kunjungan++; });
    return new Response(null, { status: 204, headers: HEADER_AMAN });
  }
  if (p === "/stat/klik" && req.method === "POST") {
    let body;
    try { body = await req.json(); } catch { return new Response(null, { status: 400 }); }
    const tautan = String(body.tautan || "");
    if (!CONFIG.linkDikenal.includes(tautan)) return new Response(null, { status: 400 });
    await catatStat((h) => { h.klik[tautan] = (h.klik[tautan] || 0) + 1; });
    return new Response(null, { status: 204, headers: HEADER_AMAN });
  }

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

  if (aksi === "site" && req.method === "GET") {
    return json({ ...(await bacaSite()), daftarBawaan: await daftarBawaan() });
  }
  if (aksi === "site" && req.method === "PUT") return simpanSite(req);
  if (aksi === "upload" && req.method === "POST") return unggah(req);
  if (aksi === "delete" && req.method === "POST") return hapusFoto(req);
  if (aksi === "backup" && req.method === "GET") return backup();
  if (aksi === "stats" && req.method === "GET") return json(await bacaStats());
  if (aksi === "log" && req.method === "GET") {
    return json(await Bun.file(`${root}/${CONFIG.fileLog}`).json().catch(() => []));
  }
  return json({ error: "Tidak ditemukan" }, 404);
}
