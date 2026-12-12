// Mengisi tautan sosial dan foto galeri tambahan dari data/site.json (diatur lewat /admin).
// Menyembunyikan foto bawaan dan foto yang belum tayang, lalu mencatat kunjungan dan klik tautan.
// Dimuat setelah gallery-flip.js. Foto baru diberi tahu lewat event 'gallery:updated'.
(function () {
  'use strict';

  // ===== PENGATURAN (ubah di sini) =====
  const DATA_CONFIG = {
    url: '/data/site.json',
    galeri: '.gallery',
    tautan: {
      instagram: '.social-link--instagram',
      facebook: '.social-link--facebook',
      threads: '.social-link--threads',
      email: '.social-link--email',
    },
    kunjungan: '/stat/kunjungan',   // dicatat sekali per tab browser
    klik: '/stat/klik',             // dicatat setiap klik tautan sosial
  };
  // =====================================

  // Foto tampil kalau tidak disembunyikan dan jadwal mulainya sudah lewat
  function aktif(item) {
    if (!item || item.tayang === false) return false;
    if (!item.mulai) return true;
    const t = Date.parse(item.mulai);
    return Number.isNaN(t) || t <= Date.now();
  }

  function isiTautan(links) {
    Object.keys(DATA_CONFIG.tautan).forEach(function (k) {
      const url = links && links[k];
      const el = document.querySelector(DATA_CONFIG.tautan[k]);
      if (el && url) el.setAttribute('href', url);
    });
  }

  // Foto bawaan ada di index.html. Yang disembunyikan atau belum waktunya tayang diberi display none.
  function sembunyikanBawaan(bawaan) {
    if (!bawaan) return;
    document.querySelectorAll(DATA_CONFIG.galeri + ' figure').forEach(function (figure) {
      const img = figure.querySelector('img');
      if (!img) return;
      let file;
      try { file = decodeURIComponent(img.getAttribute('src') || ''); } catch (e) { return; }
      if (bawaan[file] && !aktif(bawaan[file])) figure.style.display = 'none';
    });
  }

  function isiGaleri(items) {
    const galeri = document.querySelector(DATA_CONFIG.galeri);
    const tampil = items.filter(aktif);
    if (!galeri || !tampil.length) return;
    tampil.forEach(function (item) {
      const figure = document.createElement('figure');
      const img = document.createElement('img');
      img.src = '/' + item.file;
      img.alt = item.caption || 'Foto galeri';
      img.loading = 'lazy';
      figure.appendChild(img);
      if (item.caption) {
        const cap = document.createElement('figcaption');
        cap.textContent = item.caption;
        figure.appendChild(cap);
      }
      galeri.appendChild(figure);
    });
    document.dispatchEvent(new Event('gallery:updated'));
  }

  function isiVideo(items) {
    const galeri = document.querySelector(DATA_CONFIG.galeri);
    const tampil = items.filter(aktif);
    if (!galeri || !tampil.length) return;
    tampil.forEach(function (item) {
      const figure = document.createElement('figure');
      figure.className = 'figure--video';
      const video = document.createElement('video');
      video.src = '/' + item.file;
      video.controls = true;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = 'metadata';
      figure.appendChild(video);
      if (item.caption) {
        const cap = document.createElement('figcaption');
        cap.textContent = item.caption;
        figure.appendChild(cap);
      }
      galeri.appendChild(figure);
    });
    document.dispatchEvent(new Event('gallery:updated'));
  }

  // ----- Statistik -----
  function catatKunjungan() {
    try {
      if (sessionStorage.getItem('kunjungan-dicatat')) return;
      sessionStorage.setItem('kunjungan-dicatat', '1');
    } catch (e) { /* penyimpanan sesi tidak tersedia: tetap lanjut */ }
    fetch(DATA_CONFIG.kunjungan, { method: 'POST', keepalive: true }).catch(function () {});
  }

  function catatKlik(tautan) {
    fetch(DATA_CONFIG.klik, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tautan: tautan }),
      keepalive: true,
    }).catch(function () {});
  }

  function pasangKlik() {
    Object.keys(DATA_CONFIG.tautan).forEach(function (k) {
      const el = document.querySelector(DATA_CONFIG.tautan[k]);
      if (el) el.addEventListener('click', function () { catatKlik(k); });
    });
  }

  catatKunjungan();
  pasangKlik();

  fetch(DATA_CONFIG.url, { cache: 'no-store' })
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (data) {
      if (!data) return;
      isiTautan(data.links);
      sembunyikanBawaan(data.bawaan);
      isiGaleri(Array.isArray(data.gallery) ? data.gallery : []);
      isiVideo(Array.isArray(data.videos) ? data.videos : []);
    })
    .catch(function () { /* data tidak terbaca: halaman tetap pakai isi bawaan */ });
})();
