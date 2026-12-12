// Logika dashboard admin: login, tautan, galeri (unggah, caption, tampil atau draft, jadwal, hapus),
// foto bawaan (sembunyikan atau jadwalkan), statistik, dan riwayat aksi.
(() => {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const LINKS = ['instagram', 'facebook', 'threads', 'email'];
  const ui = {
    login: $('#login'), dash: $('#dash'), loginForm: $('#login-form'), loginMsg: $('#login-msg'),
    linksForm: $('#links-form'), uploadForm: $('#upload-form'), grid: $('#grid'),
    bawaan: $('#bawaan'), stats: $('#stats'),
    msg: $('#msg'), save: $('#save'), logout: $('#logout'), log: $('#log'),
  };
  let galeri = [];
  let videos = [];
  let bawaan = {};
  let daftarBawaan = [];

  function say(el, text, ok = false) {
    el.textContent = text;
    el.dataset.ok = ok ? '1' : '';
  }

  async function api(path, opts = {}) {
    const res = await fetch('/admin/api/' + path, { credentials: 'same-origin', ...opts });
    let body = {};
    try { body = await res.json(); } catch { /* balasan kosong */ }
    if (res.status === 401 && path !== 'login') {
      tampilLogin();
      throw new Error('Sesi habis, masuk lagi.');
    }
    if (!res.ok) throw new Error(body.error || 'Gagal (' + res.status + ')');
    return body;
  }

  function tampilLogin() {
    ui.dash.hidden = true;
    ui.login.hidden = false;
  }

  function tampilDash() {
    ui.login.hidden = true;
    ui.dash.hidden = false;
  }

  // Waktu dari server (ISO UTC) ke isi input datetime-local (waktu lokal browser)
  function keLocalInput(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  // Isi input datetime-local ke ISO UTC untuk server. Kosong berarti langsung tayang.
  function dariLocalInput(v) {
    if (!v) return '';
    const t = new Date(v).getTime();
    return Number.isNaN(t) ? '' : new Date(t).toISOString();
  }

  // Satu kartu foto atau video. opsi.caption: ada kolom deskripsi. opsi.hapus: ada tombol hapus.
  function kotak(item, jenis, opsi) {
    const card = document.createElement('div');
    card.className = 'card';
    card.dataset.file = item.file;
    card.dataset.jenis = jenis;

    const media = document.createElement(jenis === 'video' ? 'video' : 'img');
    media.src = '/' + encodeURI(item.file);
    if (jenis === 'video') {
      media.controls = true;
      media.preload = 'metadata';
    } else {
      media.alt = '';
      media.loading = 'lazy';
    }
    card.append(media);

    if (opsi.caption) {
      const ta = document.createElement('textarea');
      ta.value = item.caption || '';
      ta.maxLength = 300;
      ta.placeholder = 'Deskripsi';
      card.append(ta);
    }

    const tayang = document.createElement('label');
    const cek = document.createElement('input');
    cek.type = 'checkbox';
    cek.dataset.role = 'tayang';
    cek.checked = item.tayang !== false;
    tayang.append(cek, ' Tampilkan');

    const mulai = document.createElement('label');
    mulai.append('Tayang mulai ');
    const waktu = document.createElement('input');
    waktu.type = 'datetime-local';
    waktu.dataset.role = 'mulai';
    waktu.value = keLocalInput(item.mulai);
    mulai.append(waktu);

    card.append(tayang, mulai);

    if (opsi.hapus) {
      const hapus = document.createElement('button');
      hapus.type = 'button';
      hapus.className = 'danger';
      hapus.textContent = 'Hapus';
      hapus.addEventListener('click', () => hapusFoto(item.file, hapus));
      card.append(hapus);
    }
    return card;
  }

  function gambarGrid() {
    ui.grid.replaceChildren(
      ...galeri.map((item) => kotak(item, 'foto', { caption: true, hapus: true })),
      ...videos.map((item) => kotak(item, 'video', { caption: true, hapus: true }))
    );
  }

  function gambarBawaan() {
    ui.bawaan.replaceChildren(...daftarBawaan.map((file) => kotak({
      file,
      tayang: bawaan[file] ? bawaan[file].tayang : true,
      mulai: bawaan[file] ? bawaan[file].mulai : '',
    }, 'foto', { caption: false, hapus: false })));
  }

  function isiForm(site) {
    for (const k of LINKS) {
      ui.linksForm.elements[k].value = (site.links && site.links[k]) || '';
    }
    galeri = Array.isArray(site.gallery) ? site.gallery : [];
    videos = Array.isArray(site.videos) ? site.videos : [];
    bawaan = site.bawaan || {};
    daftarBawaan = Array.isArray(site.daftarBawaan) ? site.daftarBawaan : [];
    gambarGrid();
    gambarBawaan();
  }

  // ----- Statistik -----
  function tampilStatistik(s) {
    const harian = s.harian || {};
    const hariIni = new Date().toISOString().slice(0, 10);
    const minggu = Object.keys(harian).sort().slice(-7);
    const kunjunganMinggu = minggu.reduce((t, h) => t + (harian[h].kunjungan || 0), 0);
    const kunjunganHariIni = (harian[hariIni] && harian[hariIni].kunjungan) || 0;
    const klik = {};
    for (const h of minggu) {
      for (const [k, v] of Object.entries(harian[h].klik || {})) klik[k] = (klik[k] || 0) + v;
    }
    const baris = [
      `Kunjungan hari ini: ${kunjunganHariIni}`,
      `Kunjungan 7 hari terakhir: ${kunjunganMinggu}`,
      ...['instagram', 'facebook', 'threads', 'email'].map((k) => `Klik ${k} (7 hari): ${klik[k] || 0}`),
    ];
    ui.stats.replaceChildren(...baris.map((t) => {
      const li = document.createElement('li');
      li.textContent = t;
      return li;
    }));
  }

  async function muatLog() {
    const daftar = await api('log');
    ui.log.replaceChildren(...daftar.map((l) => {
      const li = document.createElement('li');
      const waktu = new Date(l.waktu).toLocaleString('id-ID');
      li.textContent = `${waktu}  ${l.aksi}: ${l.detail}`;
      return li;
    }));
  }

  async function muat() {
    isiForm(await api('site'));
    await Promise.all([
      muatLog().catch(() => {}),
      api('stats').then(tampilStatistik).catch(() => {}),
    ]);
  }

  function bacaKartu(card) {
    const ta = card.querySelector('textarea');
    const item = {
      file: card.dataset.file,
      tayang: card.querySelector('[data-role="tayang"]').checked,
      mulai: dariLocalInput(card.querySelector('[data-role="mulai"]').value),
    };
    if (ta) item.caption = ta.value.trim();
    return item;
  }

  function kumpulkan() {
    const links = {};
    for (const k of LINKS) links[k] = ui.linksForm.elements[k].value.trim();

    const gallery = [];
    const videoBaru = [];
    for (const card of ui.grid.querySelectorAll('.card')) {
      (card.dataset.jenis === 'video' ? videoBaru : gallery).push(bacaKartu(card));
    }

    const bawaanBaru = {};
    for (const card of ui.bawaan.querySelectorAll('.card')) {
      const item = bacaKartu(card);
      bawaanBaru[item.file] = { tayang: item.tayang, mulai: item.mulai };
    }
    return { links, gallery, videos: videoBaru, bawaan: bawaanBaru };
  }

  async function simpan() {
    ui.save.disabled = true;
    say(ui.msg, 'Menyimpan...');
    try {
      await api('site', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(kumpulkan()),
      });
      say(ui.msg, 'Tersimpan.', true);
    } catch (err) {
      say(ui.msg, err.message);
    } finally {
      ui.save.disabled = false;
    }
  }

  async function unggahFoto(e) {
    e.preventDefault();
    const btn = ui.uploadForm.querySelector('button');
    btn.disabled = true;
    say(ui.msg, 'Mengunggah... (foto atau video besar bisa butuh waktu)');
    try {
      await api('upload', { method: 'POST', body: new FormData(ui.uploadForm) });
      ui.uploadForm.reset();
      await muat();
      say(ui.msg, 'Berhasil diunggah.', true);
    } catch (err) {
      say(ui.msg, err.message);
    } finally {
      btn.disabled = false;
    }
  }

  async function hapusFoto(file, btn) {
    if (!confirm('Hapus foto ini dari galeri?')) return;
    btn.disabled = true;
    try {
      await api('delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file }),
      });
      await muat();
      say(ui.msg, 'Foto dihapus.', true);
    } catch (err) {
      say(ui.msg, err.message);
      btn.disabled = false;
    }
  }

  ui.loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = ui.loginForm.elements;
    say(ui.loginMsg, '');
    try {
      await api('login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user: f.user.value, pass: f.pass.value }),
      });
      f.pass.value = '';
      tampilDash();
      await muat();
    } catch (err) {
      say(ui.loginMsg, err.message);
    }
  });

  ui.logout.addEventListener('click', async () => {
    await api('logout', { method: 'POST' }).catch(() => {});
    tampilLogin();
  });

  ui.uploadForm.addEventListener('submit', unggahFoto);
  ui.save.addEventListener('click', simpan);

  (async () => {
    try {
      await api('me');
      tampilDash();
      await muat();
    } catch {
      tampilLogin();
    }
  })();
})();
