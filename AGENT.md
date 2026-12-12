# Link-in-bio static site (p1staworld)
- Website statis: index.html, style.css, script.js (jam #clock), audio.js (BGM_CONFIG). Tanpa framework/dependensi npm.
- Runtime: Bun (ghcr.io/parkervcp/yolks:bun_latest). Startup `bun run {{MAIN_FILE}}`, MAIN_FILE = index.js. Tidak ada node/npm/pip3/wget. Ada python3, git, curl, ffmpeg, zip, unzip.
- index.js: Bun.serve di 0.0.0.0, port env PORT/SERVER_PORT (10423). Di awal fetch memanggil adminHandler dari admin-server.js. Memblokir dotfile (.env, .git), /index.js, /admin-server.js, /admin-media.js, /data/log.json, /data/stats.json, /data/tmp/.
- Gaya: estetik film, palet dari foto profil (slate #264156, krem #d8c09c, cokelat #3c2d27). Playfair Display italic + DM Sans. Situs utama hitam; galeri vintage (hanya .gallery). Warna di :root style.css.
- Foto profil: img/0d777449bba017aed0c4800a67d06343.jpg. Backsound: backsound.mp3 di folder utama (belum diupload).
- Link: Instagram, Facebook, Threads, Email (WhatsApp sudah dihapus).
- Efek balik kartu: gallery-flip.js (FLIP_CONFIG). Klik foto membalik dan menampilkan figcaption.
- Galeri otomatis: `python3 fetch_galeri.py` mengisi galeri-auto/ dan menulis ulang figure di antara GALERI-AUTO:START/END di index.html. paint/ (foto manual) jangan diubah.
- fetch_deskripsi.py: caption Groq ke galeri-deskripsi.json (56 dari 85 foto). Limit harian Groq habis, jalankan lagi nanti. Caption belum dipasang ke halaman.
- Domain: p1staworld.my.id (id 163), HTTPS otomatis ke port 10423. DNS idwebhost masih A ke 163.52.135.176 (IP lama). Record MX terhapus, minta nilai ke CS idwebhost.

## Panel admin (/admin)
- Login: ADMIN_USER dan ADMIN_PASSWORD di .env (Bun memuatnya). Sesi di memori, 720 menit. Kunci 15 menit setelah 5 salah (global).
- admin-server.js: CONFIG di atas file (sesi, kunci, maks upload mentah 100 MB, folder, file data, logMaks 200, statsHari 90). Fungsi: login, logout, simpanSite, unggah, hapusFoto, backup, catat, bacaSite, daftarBawaan, catatStat.
- API: POST login, logout; GET me; GET/PUT site; POST upload; POST delete; GET backup (zip); GET stats; GET log. Semua selain login butuh cookie admin_session.
- Publik: POST /stat/kunjungan (sekali per tab, sessionStorage), POST /stat/klik body {tautan} (instagram/facebook/threads/email). Disimpan per hari di data/stats.json.
- admin-media.js: MEDIA_CONFIG (batas 1 MB). Foto ke WEBP bertahap. Video ke MP4 H.264, bitrate dihitung dari durasi (ffprobe/ffmpeg). Video terlalu panjang diminta dipotong.
- admin/index.html, admin.js, admin.css: unggah foto dan video, deskripsi, tampil/draft, jadwal tayang (datetime-local), hapus (hanya unggahan), foto bawaan (sembunyikan atau jadwal), tautan sosial, statistik 7 hari, riwayat aksi, unduh backup.

## Data
- data/site.json: links, gallery[{file, caption, tayang, mulai}], videos[], bawaan{ "path img": {tayang, mulai} }. mulai kosong = langsung tayang.
- Foto unggahan: galeri-user/. Video: media-user/. Riwayat: data/log.json. Statistik: data/stats.json. Sementara: data/tmp/ (dibersihkan otomatis).
- Foto bawaan (figure di index.html) tidak dihapus dari file, hanya disembunyikan atau dijadwalkan lewat bawaan. Daftarnya dibaca dari <div class="gallery"> (daftarBawaan).
- site-data.js: isi href tautan, tampilkan galeri dan video yang aktif, sembunyikan bawaan, catat kunjungan dan klik. Memicu gallery:updated untuk gallery-flip.js.

## Status uji
- Syntax OK (bun build), restart OK. Endpoint publik /stat/* merespons 204, data/stats.json tertulis. /admin/api/* tanpa login 401. data/log.json dan stats.json 404 dari publik.
- BELUM TERUJI: login dengan kredensial asli, unggah di browser, tampilan dan animasi, kompresi video nyata (tes 1080p 20 detik exit 137, kemungkinan RAM 1 GB).

## Belum dibuat
- Pratinjau sebelum tayang, ganti password dari dashboard, daftar dan putus sesi, cek foto dan tautan tak terpakai, pantau RAM/CPU/storage dari dashboard.
