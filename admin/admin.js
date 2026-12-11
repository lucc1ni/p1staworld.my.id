// Logika dashboard admin: login, isi tautan, unggah dan hapus foto galeri, simpan deskripsi.
(() => {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const LINKS = ['instagram', 'facebook', 'threads', 'email'];
  const ui = {
    login: $('#login'), dash: $('#dash'), loginForm: $('#login-form'), loginMsg: $('#login-msg'),
    linksForm: $('#links-form'), uploadForm: $('#upload-form'), grid: $('#grid'),
    msg: $('#msg'), save: $('#save'), logout: $('#logout'),
  };
  let galeri = [];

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

  function isiForm(site) {
    for (const k of LINKS) {
      ui.linksForm.elements[k].value = (site.links && site.links[k]) || '';
    }
    galeri = Array.isArray(site.gallery) ? site.gallery : [];
    gambarGrid();
  }

  function gambarGrid() {
    ui.grid.replaceChildren();
    galeri.forEach((item, i) => {
      const card = document.createElement('div');
      card.className = 'card';

      const img = document.createElement('img');
      img.src = '/' + item.file;
      img.alt = '';
      img.loading = 'lazy';

      const ta = document.createElement('textarea');
      ta.value = item.caption || '';
      ta.maxLength = 300;
      ta.placeholder = 'Deskripsi foto';
      ta.dataset.file = item.file;

      const hapus = document.createElement('button');
      hapus.type = 'button';
      hapus.className = 'danger';
      hapus.textContent = 'Hapus';
      hapus.addEventListener('click', () => hapusFoto(item.file, hapus));

      card.append(img, ta, hapus);
      ui.grid.appendChild(card);
    });
  }

  async function muat() {
    isiForm(await api('site'));
  }

  function kumpulkan() {
    const links = {};
    for (const k of LINKS) links[k] = ui.linksForm.elements[k].value.trim();
    const gallery = [...ui.grid.querySelectorAll('textarea')].map((ta) => ({
      file: ta.dataset.file,
      caption: ta.value.trim(),
    }));
    return { links, gallery };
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
    say(ui.msg, 'Mengunggah...');
    try {
      await api('upload', { method: 'POST', body: new FormData(ui.uploadForm) });
      ui.uploadForm.reset();
      await muat();
      say(ui.msg, 'Foto diunggah.', true);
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
