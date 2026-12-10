// Teks mengetik (typewriter) di bawah foto profil. Atur teks dan kecepatan di TYPE_CONFIG.

(function () {
  'use strict';

  // ===== PENGATURAN (ubah di sini) =====
  const TYPE_CONFIG = {
    teks: 'Jadilah seperti lilin, yang rela habis terbakar demi menerangi kegelapan.',
    selector: '#typewriter',
    mulaiDelayMs: 900,      // jeda sebelum mulai mengetik
    kecepatanMs: 55,        // jeda antar huruf
    kursor: '|',            // karakter kursor
    tahanKursorMs: 1800     // kursor tetap berkedip setelah selesai, lalu hilang
  };
  // =====================================

  const el = document.querySelector(TYPE_CONFIG.selector);
  if (!el) return;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const teks = TYPE_CONFIG.teks;

  const kursor = document.createElement('span');
  kursor.className = 'typewriter__cursor';
  kursor.textContent = TYPE_CONFIG.kursor;
  kursor.setAttribute('aria-hidden', 'true');

  if (reduceMotion) {
    el.textContent = teks;
    return;
  }

  const isi = document.createElement('span');
  el.append(isi, kursor);

  let i = 0;
  function ketik() {
    isi.textContent = teks.slice(0, i);
    i++;
    if (i <= teks.length) {
      setTimeout(ketik, TYPE_CONFIG.kecepatanMs);
    } else {
      setTimeout(function () { kursor.classList.add('is-done'); }, TYPE_CONFIG.tahanKursorMs);
    }
  }

  setTimeout(ketik, TYPE_CONFIG.mulaiDelayMs);
})();
