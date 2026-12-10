# Mengambil lukisan/ukiran domain publik dari Wikimedia Commons untuk galeri.
# Jalankan: python3 fetch_galeri.py
# Hasil: gambar di folder galeri-auto/, daftar di galeri-auto/manifest.json,
# dan figure galeri di index.html antara penanda GALERI-AUTO:START dan END.
import html
import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request

API = "https://commons.wikimedia.org/w/api.php"
UA = {"User-Agent": "p1staworld-galeri/1.0 (website pribadi)"}
OUT = "galeri-auto"
PER_QUERY = 4
QUERIES = [
    "vanitas painting",
    "memento mori painting",
    "chiaroscuro painting",
    "Renaissance engraving",
    "Albrecht Durer engraving",
    "Hieronymus Bosch painting",
    "Renaissance allegory painting",
    "Baroque saint painting chiaroscuro",
    "Renaissance religious painting",
    "Mathias Grunewald painting",
    "Titian painting",
    "Caravaggio painting",
    "Hans Holbein painting",
    "Lucas Cranach painting",
    "Giorgione painting",
    "Jacopo Pontormo painting",
    "Andrea Mantegna painting",
    "Jusepe de Ribera painting",
    "Francisco de Zurbaran painting",
    "Pieter Bruegel painting",
    "Vanitas still life skull",
    "Renaissance woodcut",
    "Renaissance etching allegory",
    "Martyrdom of saint painting",
]


def fetch(url, timeout=30):
    # Wikimedia membatasi permintaan (429): coba ulang dengan jeda makin lama.
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 5:
                raise
            time.sleep(10 * (attempt + 1))


def api(params):
    url = API + "?" + urllib.parse.urlencode(params)
    time.sleep(1)
    return json.loads(fetch(url))


def strip(v):
    return re.sub(r"<[^>]+>", "", v or "").strip()


def main():
    os.makedirs(OUT, exist_ok=True)
    items, seen = [], set()
    for q in QUERIES:
        data = api({
            "action": "query", "generator": "search", "gsrsearch": q + " filetype:bitmap",
            "gsrnamespace": 6, "gsrlimit": 12, "prop": "imageinfo",
            "iiprop": "url|extmetadata|mime", "iiurlwidth": 800, "format": "json",
        })
        pages = sorted(data.get("query", {}).get("pages", {}).values(), key=lambda p: p.get("index", 0))
        got = 0
        for p in pages:
            if got >= PER_QUERY:
                break
            if p["title"] in seen:
                continue
            ii = (p.get("imageinfo") or [{}])[0]
            meta = ii.get("extmetadata", {})
            lic = strip(meta.get("LicenseShortName", {}).get("value", ""))
            if not ("Public domain" in lic or "CC0" in lic or lic.startswith("PD")):
                continue
            mime, thumb = ii.get("mime", ""), ii.get("thumburl")
            if mime not in ("image/jpeg", "image/png") or not thumb:
                continue
            seen.add(p["title"])
            base = p["title"].split(":", 1)[1].rsplit(".", 1)[0]
            ext = ".jpg" if mime == "image/jpeg" else ".png"
            name = re.sub(r"[^a-z0-9]+", "-", base.lower()).strip("-")[:60] + ext
            path = os.path.join(OUT, name)
            if not os.path.exists(path):
                time.sleep(2)
                data = fetch(thumb, timeout=60)
                with open(path, "wb") as f:
                    f.write(data)
            items.append({
                "file": f"{OUT}/{name}",
                "title": base,
                "artist": strip(meta.get("Artist", {}).get("value", "")),
                "license": lic,
                "source": "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(p["title"].replace(" ", "_")),
            })
            got += 1
        print(f"{q}: {got} gambar")

    with open(os.path.join(OUT, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(items, f, ensure_ascii=False, indent=2)

    figs = "\n".join(
        f'          <figure><img src="{it["file"]}" alt="{html.escape(it["title"], quote=True)}" loading="lazy"></figure>'
        for it in items
    )
    with open("index.html", encoding="utf-8") as f:
        page = f.read()
    new_page, n = re.subn(
        r"(<!-- GALERI-AUTO:START -->).*?(<!-- GALERI-AUTO:END -->)",
        lambda m: m.group(1) + "\n" + figs + "\n          " + m.group(2),
        page, count=1, flags=re.S,
    )
    if n != 1:
        raise SystemExit("Penanda GALERI-AUTO tidak ditemukan di index.html")
    with open("index.html", "w", encoding="utf-8") as f:
        f.write(new_page)
    print(f"Total {len(items)} gambar ditambahkan ke galeri.")


if __name__ == "__main__":
    main()
