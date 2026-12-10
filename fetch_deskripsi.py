#!/usr/bin/env python3
# Membuat deskripsi otomatis untuk foto galeri lewat Groq (vision).
# Pengaturan ada di CONFIG. Hasil disimpan di galeri-deskripsi.json (foto yang sudah ada tidak diproses ulang),
# lalu dipasang sebagai <figcaption> dan alt di index.html.
# Jalankan: python3 fetch_deskripsi.py
# Catatan: fetch_galeri.py menulis ulang blok GALERI-AUTO, jadi jalankan fetch_deskripsi.py lagi setelah itu.
import base64
import glob
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

CONFIG = {
    "model": "qwen/qwen3.8-27b",
    "endpoint": "https://api.groq.com/openai/v1/chat/completions",
    "folder": ["paint", "galeri-auto"],
    "file_db": "galeri-deskripsi.json",
    "file_html": "index.html",
    "jeda_detik": 4,
    "maks_token": 120,
    "prompt": (
        "Tulis deskripsi singkat dalam bahasa Indonesia untuk gambar ini, maksimal 18 kata, "
        "gaya puitis dan sedikit gelap. Sebutkan hanya yang benar-benar terlihat. "
        "Jawab hanya dengan kalimat deskripsinya, tanpa tanda kutip."
    ),
}


def muat_env(path=".env"):
    if not os.path.exists(path):
        return
    for baris in open(path, encoding="utf-8"):
        baris = baris.strip()
        if not baris or baris.startswith("#") or "=" not in baris:
            continue
        kunci, nilai = baris.split("=", 1)
        os.environ.setdefault(kunci.strip(), nilai.strip().strip('"').strip("'"))


def deskripsikan(path, kunci):
    with open(path, "rb") as f:
        b64 = base64.b64encode(f.read()).decode("ascii")
    body = {
        "model": CONFIG["model"],
        "messages": [{
            "role": "user",
            "content": [
                {"type": "text", "text": CONFIG["prompt"]},
                {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64," + b64}},
            ],
        }],
        "temperature": 0.7,
        "max_completion_tokens": CONFIG["maks_token"],
    }
    for percobaan in range(4):
        req = urllib.request.Request(
            CONFIG["endpoint"],
            data=json.dumps(body).encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "Authorization": "Bearer " + kunci,
                "User-Agent": "galeri-deskripsi/1.0",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                data = json.load(r)
            teks = data["choices"][0]["message"]["content"] or ""
            teks = re.sub(r"<think>.*?</think>", "", teks, flags=re.S)
            return " ".join(teks.split()).strip().strip('"')
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 503) and percobaan < 3:
                time.sleep(10 * (percobaan + 1))
                continue
            raise RuntimeError("HTTP %d: %s" % (e.code, e.read()[:300].decode("utf-8", "replace")))


def pasang_ke_html(db):
    teks_html = open(CONFIG["file_html"], encoding="utf-8").read()
    pola = re.compile(
        r'<figure><img src="([^"]+)" alt="[^"]*" loading="lazy">(?:<figcaption>.*?</figcaption>)?</figure>',
        re.S,
    )
    jumlah = 0

    def ganti(m):
        nonlocal jumlah
        src = m.group(1)
        kunci = urllib.parse.unquote(src)
        if kunci not in db:
            return m.group(0)
        jumlah += 1
        teks = html.escape(db[kunci], quote=True)
        return '<figure><img src="%s" alt="%s" loading="lazy"><figcaption>%s</figcaption></figure>' % (src, teks, teks)

    hasil = pola.sub(ganti, teks_html)
    open(CONFIG["file_html"], "w", encoding="utf-8").write(hasil)
    print("Keterangan dipasang di %d foto." % jumlah)


def main():
    muat_env()
    kunci = os.environ.get("GROQ_API_KEY", "")
    if not kunci:
        sys.exit("GROQ_API_KEY tidak ditemukan di .env")

    db = json.load(open(CONFIG["file_db"], encoding="utf-8")) if os.path.exists(CONFIG["file_db"]) else {}

    daftar = []
    for folder in CONFIG["folder"]:
        daftar += sorted(glob.glob(os.path.join(folder, "*.jpg")))

    baru = 0
    for path in daftar:
        if path in db:
            continue
        db[path] = deskripsikan(path, kunci)
        baru += 1
        print(path, "->", db[path], flush=True)
        with open(CONFIG["file_db"], "w", encoding="utf-8") as f:
            json.dump(db, f, ensure_ascii=False, indent=2)
        time.sleep(CONFIG["jeda_detik"])

    print("Selesai. %d deskripsi baru, total %d." % (baru, len(db)))
    pasang_ke_html(db)


if __name__ == "__main__":
    main()
