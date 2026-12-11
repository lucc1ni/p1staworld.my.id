// Mengisi tautan sosial dan foto galeri tambahan dari data/site.json (diatur lewat /admin).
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
  };
  // =====================================

  function isiTautan(links) {
    Object.keys(DATA_CONFIG.tautan).forEach(function (k) {
      const url = links && links[k];
      const el = document.querySelector(DATA_CONFIG.tautan[k]);
      if (el && url) el.setAttribute('href', url);
    });
  }

  function isiGaleri(items) {
    const galeri = document.querySelector(DATA_CONFIG.galeri);
    if (!galeri || !items.length) return;
    items.forEach(function (item) {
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

  fetch(DATA_CONFIG.url, { cache: 'no-store' })
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (data) {
      if (!data) return;
      isiTautan(data.links);
      isiGaleri(Array.isArray(data.gallery) ? data.gallery : []);
    })
    .catch(function () { /* data tidak terbaca: halaman tetap pakai isi bawaan */ });
})();
