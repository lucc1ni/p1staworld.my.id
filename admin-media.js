// Kompres foto dan video otomatis saat diunggah lewat dashboard admin, dengan ffmpeg.
// Target ukuran ada di MEDIA_CONFIG. Hasil akhir selalu di bawah batas itu.
import { stat, unlink } from "node:fs/promises";

// ===== PENGATURAN (ubah di sini) =====
export const MEDIA_CONFIG = {
  batasByte: 1024 * 1024,      // target maksimal hasil kompres, 1 MB
  foto: {
    ekstensiHasil: ".webp",
    tahap: [                   // dicoba berurutan sampai ukurannya pas
      { lebar: 1600, kualitas: 80 },
      { lebar: 1200, kualitas: 70 },
      { lebar: 900, kualitas: 60 },
      { lebar: 700, kualitas: 50 },
    ],
  },
  video: {
    ekstensiHasil: ".mp4",
    tinggiTahap: [720, 480, 360], // resolusi yang dicoba, dari besar ke kecil
    audioKbps: 48,
    cadangan: 0.92,            // pakai 92% batas supaya aman
    minVideoKbps: 60,          // di bawah ini kualitas terlalu buruk, video dianggap terlalu panjang
  },
};
// =====================================

async function jalankan(args) {
  const proc = Bun.spawn(args, { stdout: "pipe", stderr: "pipe" });
  const [kode, err] = await Promise.all([proc.exited, new Response(proc.stderr).text()]);
  if (kode !== 0) throw new Error(err.split("\n").filter(Boolean).slice(-2).join(" ") || "ffmpeg gagal");
}

async function ukuran(path) {
  return (await stat(path)).size;
}

async function hapus(path) {
  await unlink(path).catch(() => {});
}

// Foto: diubah ke WEBP, lebar dan kualitas turun bertahap sampai di bawah batas.
// Mengembalikan path hasil dan ukurannya. Gambar bergerak (GIF) diambil frame pertama.
export async function kompresFoto(src, outBase) {
  const out = outBase + MEDIA_CONFIG.foto.ekstensiHasil;
  for (const t of MEDIA_CONFIG.foto.tahap) {
    await jalankan([
      "ffmpeg", "-y", "-loglevel", "error", "-i", src,
      "-vf", `scale='min(iw,${t.lebar})':-2`,
      "-frames:v", "1", "-c:v", "libwebp", "-quality", String(t.kualitas), out,
    ]);
    const size = await ukuran(out);
    if (size <= MEDIA_CONFIG.batasByte) return { path: out, size };
  }
  const size = await ukuran(out);
  if (size > MEDIA_CONFIG.batasByte) {
    await hapus(out);
    throw new Error("Foto tidak bisa diperkecil sampai 1 MB, coba foto lain");
  }
  return { path: out, size };
}

async function durasiDetik(src) {
  const proc = Bun.spawn(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src], { stdout: "pipe" });
  const teks = (await new Response(proc.stdout).text()).trim();
  await proc.exited;
  const d = parseFloat(teks);
  if (!d || d <= 0) throw new Error("Durasi video tidak terbaca");
  return d;
}

// Video: diubah ke MP4 H.264 dengan bitrate yang dihitung dari durasi, supaya total di bawah 1 MB.
export async function kompresVideo(src, outBase) {
  const cfg = MEDIA_CONFIG.video;
  const out = outBase + cfg.ekstensiHasil;
  const dur = await durasiDetik(src);
  const totalKbps = (MEDIA_CONFIG.batasByte * cfg.cadangan * 8) / 1000 / dur;
  const videoKbps = Math.floor(totalKbps - cfg.audioKbps);
  if (videoKbps < cfg.minVideoKbps) {
    throw new Error(`Video terlalu panjang (${Math.round(dur)} detik) untuk 1 MB. Potong dulu jadi lebih pendek.`);
  }
  for (const tinggi of cfg.tinggiTahap) {
    await jalankan([
      "ffmpeg", "-y", "-loglevel", "error", "-i", src,
      "-vf", `scale=-2:'min(ih,${tinggi})'`,
      "-c:v", "libx264", "-preset", "veryfast", "-profile:v", "main",
      "-b:v", `${videoKbps}k`, "-maxrate", `${videoKbps}k`, "-bufsize", `${videoKbps * 2}k`,
      "-c:a", "aac", "-b:a", `${cfg.audioKbps}k`,
      "-movflags", "+faststart", out,
    ]);
    const size = await ukuran(out);
    if (size <= MEDIA_CONFIG.batasByte) return { path: out, size };
  }
  await hapus(out);
  throw new Error("Video tidak bisa diperkecil sampai 1 MB, potong dulu jadi lebih pendek");
}
