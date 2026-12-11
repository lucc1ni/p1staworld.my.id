// Efek balik kartu untuk galeri: klik foto, kartu berputar dan menampilkan deskripsi di belakangnya.
// Deskripsi diambil dari <figcaption> di tiap figure (diisi oleh fetch_deskripsi.py).
// Atur tampilan dan kecepatan di FLIP_CONFIG di bawah ini.

(function () {
  'use strict';

  // ===== PENGATURAN (ubah di sini) =====
  const FLIP_CONFIG = {
    durasiMs: 850,                                   // lama putaran dalam milidetik
    sudutDerajat: 180,                               // sudut putar, 180 = balik penuh
    kurva: 'cubic-bezier(.45, .05, .2, 1)',          // kehalusan gerakan
    teksKosong: 'Deskripsi belum ditambahkan.',      // teks belakang jika belum ada deskripsi
    selector: '.gallery figure'                      // foto yang bisa dibalik
  };
  // =====================================

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const gaya = document.documentElement.style;
  gaya.setProperty('--flip-dur', (reduceMotion ? 0 : FLIP_CONFIG.durasiMs) + 'ms');
  gaya.setProperty('--flip-ease', FLIP_CONFIG.kurva);
  gaya.setProperty('--flip-angle', FLIP_CONFIG.sudutDerajat + 'deg');

  function siapkan(figure) {
    if (figure.dataset.flip) return;
    const img = figure.querySelector('img');
    if (!img) return;

    const caption = figure.querySelector('figcaption');
    const teks = caption ? caption.textContent.trim() : '';

    const inner = document.createElement('div');
    inner.className = 'flip-inner';

    const depan = document.createElement('div');
    depan.className = 'flip-face flip-front';
    depan.appendChild(img);

    const belakang = document.createElement('div');
    belakang.className = 'flip-face flip-back';
    const p = document.createElement('p');
    p.textContent = teks || FLIP_CONFIG.teksKosong;
    belakang.appendChild(p);

    inner.append(depan, belakang);
    if (caption) caption.remove();
    figure.appendChild(inner);

    figure.dataset.flip = '1';
    figure.tabIndex = 0;
    figure.setAttribute('role', 'button');
    figure.setAttribute('aria-pressed', 'false');
  }

  function balik(figure) {
    const aktif = figure.classList.toggle('is-flipped');
    figure.setAttribute('aria-pressed', String(aktif));
  }

  document.querySelectorAll(FLIP_CONFIG.selector).forEach(siapkan);
  // Foto yang ditambahkan dari dashboard admin (site-data.js)
  document.addEventListener('gallery:updated', function () {
    document.querySelectorAll(FLIP_CONFIG.selector).forEach(siapkan);
  });

  document.addEventListener('click', function (e) {
    const figure = e.target.closest(FLIP_CONFIG.selector);
    if (figure && figure.dataset.flip) balik(figure);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const figure = e.target.closest(FLIP_CONFIG.selector);
    if (figure && figure.dataset.flip) {
      e.preventDefault();
      balik(figure);
    }
  });
})();
