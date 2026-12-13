// public/js/app.js
// Shell: memuat halaman ke iframe dan meneruskan data dari server.
// Semua data (katalog, pesanan, komentar, QRIS, status) disimpan di database lewat API.

let PR = [];
const f = document.getElementById('f');
const adx = document.getElementById('adx');
const addp = document.getElementById('addp');

// Browser hanya menyimpan ID pesanannya sendiri. Isi pesanan ada di server.
let MINE = [];
try { MINE = JSON.parse(localStorage.getItem('bls_mine') || '[]'); } catch (e) {}

let CM = [];
let QR = '';
let W = {};

const B = (h) => (h.match(/([A-Za-z0-9]+)\.html/) || [])[1];

// CSS tambahan untuk halaman admin agar lebarnya menyesuaikan layar.
const ADMIN_CSS = '.max-w-\\[390px\\]{max-width:100%!important}'
  + '@media(min-width:768px){.max-w-\\[390px\\]{max-width:1100px!important}}'
  + '.min-h-\\[884px\\]{min-height:100dvh!important}'
  + '.brief-panel p{white-space:pre-line!important}';

async function api(method, url, body) {
  try {
    const r = await fetch(url, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (r.status === 401) location.href = '/admin/login.html';
    return r;
  } catch (e) {
    console.error('Gagal menghubungi server:', e);
    return null;
  }
}

// Katalog diambil dari server setiap kali halaman yang memakainya dibuka.
async function loadProducts() {
  try {
    const r = await fetch('/api/products', { cache: 'no-store' });
    const list = r.ok ? await r.json() : null;
    if (Array.isArray(list) && list.length) PR = list;
  } catch (e) { console.error('Gagal memuat katalog dari server:', e); }
  // Cadangan: kalau server belum bisa memberi katalog, pakai katalog bawaan di public/js/products.js.
  if (!PR.length && Array.isArray(window.__PRODUCTS_SEED)) {
    PR = window.__PRODUCTS_SEED.map((p) => Object.assign({ kind: 'Web', tipe: p.cat || '' }, p));
  }
  PR.forEach((p) => { if (W[p.id]) p.words = W[p.id]; });
}

function dataUntuk(k, pid, d) {
  const J = JSON.stringify;
  const orders = d.orders || [];
  let p = '';
  if (k === 'StudioHome' || k === 'StudioCatalog') {
    p = 'window.__PRODUCTS=' + J(PR.map((x) => ({ id: x.id, name: x.name, cat: x.cat, emoji: x.emoji, url: x.url, desc: x.desc, price: x.price, photo: x.photo }))) + ';window.__ph=' + ph.toString() + ';';
  }
  if (k === 'StudioHome') p += 'window.__COMMENTS=' + J(CM) + ';';
  if (k === 'StudioOrder') p = 'window.__PRODUCT=' + J(PR.find((x) => x.id == pid) || null) + ';';
  if (k === 'StudioOrder' || k === 'StudioHistory') p += 'window.__ORDERS=' + J(orders) + ';window.__LAST=' + J(orders[orders.length - 1] || null) + ';';
  if (k === 'StudioAdminEditProduct') p = 'window.__PRODUCT=' + J(PR.find((x) => x.id == pid) || null) + ';';
  if (k === 'StudioAdmin') p = 'window.__ORDERS=' + J(orders) + ';window.__ST=' + J(d.st || {}) + ';';
  if (k === 'StudioAdminProducts') p = 'window.__PRODUCTS=' + J(PR.map((x) => ({ id: x.id, name: x.name, cat: x.cat, emoji: x.emoji, price: x.price, words: x.words, photo: x.photo }))) + ';window.__QRIS=' + J(QR) + ';';
  if (k === 'StudioOrder' && QR) p += 'window.__QRIS=' + J(QR) + ';';
  return p;
}

function homefixKu() {
// public/js/homefix.js
// Kelola Home (admin): banner promo bisa ditambah, diubah, diurutkan, dinonaktifkan, dan dihapus.
// Komentar diambil dari database dan memakai foto profil default (siluet), bukan emoji.
document.addEventListener('DOMContentLoaded', function () {

  // Status bar "9:41" dari desain demo dibuang.
  var jam = Array.prototype.find.call(document.querySelectorAll('span'), function (s) {
    return s.textContent.trim() === '9:41';
  });
  if (jam && jam.parentElement) jam.parentElement.remove();

  var UTAMA = 'border:0;border-radius:999px;padding:9px 14px;font:600 13px Poppins,system-ui,Arial,sans-serif;cursor:pointer;background:#B84B72;color:#fff';
  var KEDUA = 'border:1px solid #B84B72;border-radius:999px;padding:7px 12px;font:600 12px Poppins,system-ui,Arial,sans-serif;cursor:pointer;background:#fff;color:#B84B72';
  var INPUT = 'width:100%;box-sizing:border-box;font:inherit;font-size:14px;padding:8px 10px;border:1px solid #efcfdc;border-radius:10px;background:#fffafc';
  var KARTU = 'background:#fff;border:1px solid #efcfdc;border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:10px;box-sizing:border-box';
  var SILUET = '<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true"><rect width="64" height="64" rx="32" fill="#FCE1EA"/><circle cx="32" cy="25" r="11" fill="#B84B72"/><path d="M12 58c2-12 11-19 20-19s18 7 20 19z" fill="#B84B72"/></svg>';

  function el(tag, teks, gaya) {
    var e = document.createElement(tag);
    if (teks !== undefined && teks !== null) e.textContent = teks;
    if (gaya) e.setAttribute('style', gaya);
    return e;
  }
  function tombol(teks, gaya, aksi) {
    var b = el('button', teks, gaya);
    b.type = 'button';
    b.onclick = aksi;
    return b;
  }
  function input(nilai, placeholder, gaya) {
    var i = document.createElement('input');
    i.type = 'text';
    i.value = nilai || '';
    i.placeholder = placeholder || '';
    i.setAttribute('style', gaya || INPUT);
    return i;
  }
  function bintang(n) {
    n = Math.max(0, Math.min(5, Number(n) || 0));
    return '★'.repeat(n) + '☆'.repeat(5 - n);
  }

  // Cari kartu (wadah) yang memuat judul tertentu, supaya bisa diganti.
  function cariKartu(judul) {
    var hit = Array.prototype.filter.call(document.querySelectorAll('h1,h2,h3'), function (h) {
      return h.textContent.trim().indexOf(judul) === 0;
    })[0];
    if (!hit) return null;
    return hit.closest('.rounded-xl') || hit.closest('section') || hit.parentElement;
  }

  // ---------- Banner Promo ----------
  var promo = [];
  var kartuPromo = cariKartu('Banner Promo');

  function simpanPromo(status) {
    var bersih = promo.map(function (p) {
      return { id: p.id, label: p.label, title: p.title, desc: p.desc, icon: p.icon, aktif: p.aktif };
    });
    status.textContent = 'Menyimpan...';
    status.style.color = '#6b5a66';
    fetch('/api/admin/promos', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ promos: bersih }),
    }).then(function (r) {
      return r.json().then(function (j) { return { ok: r.ok, j: j }; }, function () { return { ok: r.ok, j: {} }; });
    }).then(function (h) {
      if (!h.ok) throw new Error(h.j.error || 'kode error');
      status.textContent = 'Promo tersimpan. Tampil di beranda sekarang.';
      status.style.color = '#2e7d4f';
      promo = h.j.promos || promo;
      gambarPromo();
    }).catch(function (e) {
      status.textContent = 'Gagal menyimpan: ' + e.message;
      status.style.color = '#B84B72';
    });
  }

  function gambarPromo() {
    var wadah = el('div', null, 'display:flex;flex-direction:column;gap:10px');
    var head = el('div', null, 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap');
    head.appendChild(el('strong', 'Banner Promo (' + promo.length + ')', 'font-size:16px;color:#3a2330'));
    head.appendChild(tombol('+ Promo', UTAMA, function () {
      promo.push({ id: '', label: '', title: 'Judul promo baru', desc: '', icon: '🎁', aktif: true });
      gambarPromo();
    }));
    wadah.appendChild(head);
    wadah.appendChild(el('div', 'Promo yang aktif tampil di beranda. Yang nonaktif disimpan tapi disembunyikan.', 'font-size:12px;color:#8a6b7a'));

    promo.forEach(function (p, i) {
      var baris = el('div', null, KARTU);
      var atas = el('div', null, 'display:flex;gap:8px;align-items:center;flex-wrap:wrap');
      var ikon = input(p.icon, 'ikon', INPUT + ';width:70px;text-align:center;font-size:18px');
      ikon.oninput = function () { p.icon = ikon.value; };
      var label = input(p.label, 'Label kecil, contoh: Mensive Special', INPUT + ';flex:1;min-width:160px');
      label.oninput = function () { p.label = label.value; };
      var aktifBtn = tombol(p.aktif ? 'Aktif' : 'Nonaktif', p.aktif ? UTAMA : KEDUA, function () {
        p.aktif = !p.aktif;
        gambarPromo();
      });
      atas.appendChild(ikon);
      atas.appendChild(label);
      atas.appendChild(aktifBtn);
      baris.appendChild(atas);

      var judulIn = input(p.title, 'Judul promo', INPUT + ';font-weight:600');
      judulIn.oninput = function () { p.title = judulIn.value; };
      baris.appendChild(judulIn);

      var deskIn = input(p.desc, 'Deskripsi singkat (opsional)', INPUT);
      deskIn.oninput = function () { p.desc = deskIn.value; };
      baris.appendChild(deskIn);

      var aksi = el('div', null, 'display:flex;gap:8px;flex-wrap:wrap');
      aksi.appendChild(tombol('Naik', KEDUA, function () {
        if (i === 0) return;
        var t = promo[i]; promo[i] = promo[i - 1]; promo[i - 1] = t;
        gambarPromo();
      }));
      aksi.appendChild(tombol('Turun', KEDUA, function () {
        if (i === promo.length - 1) return;
        var t = promo[i]; promo[i] = promo[i + 1]; promo[i + 1] = t;
        gambarPromo();
      }));
      var hapus = tombol('Hapus', KEDUA, function () {
        if (hapus.dataset.yakin !== '1') {
          hapus.dataset.yakin = '1';
          hapus.textContent = 'Yakin hapus?';
          hapus.setAttribute('style', UTAMA);
          return;
        }
        promo.splice(i, 1);
        gambarPromo();
      });
      aksi.appendChild(hapus);
      baris.appendChild(aksi);
      wadah.appendChild(baris);
    });

    var footer = el('div', null, 'display:flex;flex-direction:column;gap:8px;margin-top:4px');
    var status = el('div', null, 'font-size:13px;min-height:1.2em;color:#6b5a66');
    var simpan = tombol('Simpan Promo', UTAMA, function () {
      if (promo.some(function (p) { return !p.title.trim(); })) {
        status.textContent = 'Judul promo tidak boleh kosong.';
        status.style.color = '#B84B72';
        return;
      }
      simpanPromo(status);
    });
    simpan.setAttribute('style', UTAMA + ';width:100%');
    footer.appendChild(simpan);
    footer.appendChild(status);
    wadah.appendChild(footer);

    var kartu = el('div', null, KARTU.replace('gap:10px', 'gap:12px'));
    kartu.appendChild(wadah);
    if (kartuPromo && kartuPromo.parentNode) {
      kartuPromo.parentNode.replaceChild(kartu, kartuPromo);
      kartuPromo = kartu;
    }
  }

  fetch('/api/admin/promos', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) {
    promo = Array.isArray(d) ? d : [];
    if (kartuPromo) gambarPromo();
  }).catch(function (e) {
    console.error('Promo gagal dimuat:', e);
  });

  // ---------- Komentar & Review ----------
  var kartuKomentar = cariKartu('Komentar');
  if (kartuKomentar && kartuKomentar.parentNode) {
    var isi = el('div', null, 'display:flex;flex-direction:column;gap:10px');
    var head = el('div', null, 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap');
    var judul = el('strong', 'Komentar & Review', 'font-size:16px;color:#3a2330');
    head.appendChild(judul);
    head.appendChild(el('span', 'Dari pembeli', 'font-size:12px;color:#8a6b7a'));
    isi.appendChild(head);
    var daftar = el('div', 'Memuat komentar...', 'display:flex;flex-direction:column;gap:10px;font-size:13px;color:#8a6b7a');
    isi.appendChild(daftar);

    var kartuBaru = el('div', null, KARTU);
    kartuBaru.appendChild(isi);
    kartuKomentar.parentNode.replaceChild(kartuBaru, kartuKomentar);

    fetch('/api/comments', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (arr) {
      var list = Array.isArray(arr) ? arr.slice().reverse() : [];
      judul.textContent = 'Komentar & Review (' + list.length + ')';
      daftar.innerHTML = '';
      daftar.style.color = '';
      if (!list.length) { daftar.textContent = 'Belum ada komentar dari pembeli.'; return; }
      list.forEach(function (c) {
        var baris = el('div', null, 'display:flex;gap:12px;align-items:flex-start;border:1px solid #efcfdc;border-radius:14px;padding:12px;background:#fffafc');
        var foto = document.createElement('div');
        foto.style.cssText = 'width:44px;height:44px;flex-shrink:0;border-radius:50%;overflow:hidden';
        if (c.photo) {
          var img = document.createElement('img');
          img.src = c.photo;
          img.setAttribute('style', 'width:100%;height:100%;object-fit:cover');
          foto.appendChild(img);
        } else {
          foto.innerHTML = SILUET;
        }
        var teksWrap = el('div', null, 'display:flex;flex-direction:column;gap:4px;min-width:0;flex:1');
        teksWrap.appendChild(el('strong', c.n || 'Pembeli', 'font-size:14px;color:#3a2330'));
        teksWrap.appendChild(el('span', bintang(c.s), 'font-size:12px;color:#B84B72'));
        teksWrap.appendChild(el('span', c.t || '', 'font-size:13px;color:#4a3a44;word-break:break-word'));
        baris.appendChild(foto);
        baris.appendChild(teksWrap);
        daftar.appendChild(baris);
      });
    }).catch(function (e) {
      daftar.textContent = 'Komentar gagal dimuat: ' + e.message;
      daftar.style.color = '#B84B72';
    });
  }
});
}

function promofixKu() {
// public/js/promofix.js
// Beranda (user): banner promo diambil dari server, hanya yang aktif.
document.addEventListener('DOMContentLoaded', function () {
  var track = document.getElementById('promo-track');
  if (!track) return;
  var bagian = track.closest('section') || track.parentElement;

  fetch('/api/promos', { cache: 'no-store' }).then(function (r) {
    return r.ok ? r.json() : null;
  }).then(function (daftar) {
    if (!Array.isArray(daftar)) return;
    var aktif = daftar.filter(function (p) { return p.aktif !== false && p.title; });
    if (!aktif.length) {
      if (bagian) bagian.style.display = 'none';
      return;
    }
    track.innerHTML = '';
    aktif.forEach(function (p) {
      var slide = document.createElement('div');
      slide.className = 'w-full shrink-0 p-4 flex items-center justify-between gap-3';

      var kiri = document.createElement('div');
      kiri.className = 'flex flex-col items-start gap-1.5 flex-1 min-w-0';
      if (p.label) {
        var lbl = document.createElement('span');
        lbl.className = 'inline-flex rounded-full bg-light-tertiary px-2.5 py-0.5 font-label text-label-sm text-light-on-tertiary';
        lbl.textContent = p.label;
        kiri.appendChild(lbl);
      }
      var h = document.createElement('h2');
      h.className = 'font-title text-title-lg text-light-on-secondary-container text-balance';
      h.textContent = p.title;
      kiri.appendChild(h);
      if (p.desc) {
        var d = document.createElement('p');
        d.className = 'font-body text-body-sm text-light-on-secondary-container';
        d.textContent = p.desc;
        kiri.appendChild(d);
      }

      var ikon = document.createElement('span');
      ikon.className = 'text-4xl shrink-0';
      ikon.textContent = p.icon || '🎁';

      slide.appendChild(kiri);
      slide.appendChild(ikon);
      track.appendChild(slide);
    });
  }).catch(function (e) {
    console.error('Promo gagal dimuat:', e);
  });
});
}

function briefKu() {
  // Kelola Produk: tombol "Brief Pesanan" untuk melihat catatan lengkap setiap pembeli.
  var UTAMA = 'border:0;border-radius:999px;padding:9px 14px;font:600 13px Poppins,system-ui,Arial,sans-serif;cursor:pointer;background:#B84B72;color:#fff';
  var KEDUA = 'border:1px solid #B84B72;border-radius:999px;padding:8px 13px;font:600 13px Poppins,system-ui,Arial,sans-serif;cursor:pointer;background:#fff;color:#B84B72';
  var tries = 0;
  function pasang() {
    // Tombol Brief ditempel setelah tombol yang sudah ada di bar atas.
    var urutan = ['Riwayat Pesanan', '+ Jenis baru', '+ Katalog baru'];
    var acuan = null;
    urutan.some(function (teks) {
      acuan = Array.prototype.find.call(document.querySelectorAll('button'), function (b) {
        return b.textContent.trim() === teks;
      }) || null;
      return !!acuan;
    });
    if (!acuan) {
      if (++tries < 60) setTimeout(pasang, 200);
      return;
    }
    if (document.getElementById('bls-brief-btn')) return;
    var tombol = document.createElement('button');
    tombol.id = 'bls-brief-btn';
    tombol.type = 'button';
    tombol.textContent = 'Brief Pesanan';
    tombol.setAttribute('style', acuan.getAttribute('style') || KEDUA);
    tombol.onclick = bukaBrief;
    acuan.insertAdjacentElement('afterend', tombol);
  }

  function bukaBrief() {
    var lapis = document.createElement('div');
    lapis.style.cssText = 'position:fixed;inset:0;background:rgba(58,35,48,.45);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto;z-index:400;box-sizing:border-box';
    var kartu = document.createElement('div');
    kartu.style.cssText = 'background:#fff;border-radius:20px;padding:18px;width:100%;max-width:640px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box;margin:auto 0;font-family:Poppins,system-ui,Arial,sans-serif;color:#3a2330';
    var head = document.createElement('div');
    head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px';
    var judul = document.createElement('strong');
    judul.textContent = 'Brief Pesanan';
    judul.style.fontSize = '17px';
    var tutup = document.createElement('button');
    tutup.type = 'button';
    tutup.textContent = 'Tutup';
    tutup.setAttribute('style', KEDUA);
    tutup.onclick = function () { lapis.remove(); };
    head.appendChild(judul);
    head.appendChild(tutup);
    var cari = document.createElement('input');
    cari.type = 'text';
    cari.placeholder = 'Cari kode pesanan, contoh: NT-2636';
    cari.style.cssText = 'width:100%;box-sizing:border-box;font:inherit;font-size:14px;padding:9px 11px;border:1px solid #efcfdc;border-radius:10px;background:#fffafc';
    var daftar = document.createElement('div');
    daftar.style.cssText = 'display:flex;flex-direction:column;gap:12px';
    kartu.appendChild(head);
    kartu.appendChild(cari);
    kartu.appendChild(daftar);
    lapis.appendChild(kartu);
    lapis.addEventListener('click', function (e) { if (e.target === lapis) lapis.remove(); });
    document.body.appendChild(lapis);

    var semua = [];
    function gambar() {
      daftar.innerHTML = '';
      var q = cari.value.trim().toUpperCase();
      var hasil = semua.filter(function (o) {
        return !q || String(o.id).toUpperCase().indexOf(q) !== -1;
      });
      if (!hasil.length) {
        daftar.textContent = 'Belum ada pesanan.';
        return;
      }
      hasil.forEach(function (o) {
        var kotak = document.createElement('div');
        kotak.style.cssText = 'border:1px solid #efcfdc;border-radius:16px;padding:12px;display:flex;flex-direction:column;gap:8px';
        var atas = document.createElement('div');
        atas.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap';
        var info = document.createElement('div');
        info.textContent = String(o.id) + ' · ' + (o.name || '-') + ' · ' + (o.total || '-') + (o.date ? ' · ' + o.date : '');
        info.style.cssText = 'font-weight:600;font-size:14px;color:#B84B72';
        var isi = document.createElement('pre');
        isi.style.cssText = 'margin:0;white-space:pre-wrap;word-break:break-word;font:12.5px/1.5 ui-monospace,Consolas,monospace;background:#fffafc;border:1px solid #efcfdc;border-radius:12px;padding:10px;max-height:340px;overflow:auto';
        isi.textContent = o.brief || 'Brief belum tersimpan untuk pesanan ini (pesanan dibuat sebelum fitur brief).';
        atas.appendChild(info);
        if (o.brief) {
          var salin = document.createElement('button');
          salin.type = 'button';
          salin.textContent = 'Salin brief';
          salin.setAttribute('style', UTAMA);
          salin.onclick = function () {
            var teks = isi.textContent;
            var berhasil = function () {
              salin.textContent = 'Tersalin ✓';
              setTimeout(function () { salin.textContent = 'Salin brief'; }, 2000);
            };
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(teks).then(berhasil, function () {});
            } else {
              var area = document.createElement('textarea');
              area.value = teks;
              document.body.appendChild(area);
              area.select();
              try { if (document.execCommand('copy')) berhasil(); } catch (e) {}
              area.remove();
            }
          };
          atas.appendChild(salin);
        }
        kotak.appendChild(atas);
        kotak.appendChild(isi);
        daftar.appendChild(kotak);
      });
    }

    cari.oninput = gambar;
    fetch('/api/admin/orders', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) {
      semua = Array.isArray(d.orders) ? d.orders.slice().reverse() : [];
      gambar();
    }).catch(function (e) {
      daftar.textContent = 'Gagal memuat brief: ' + e.message;
    });
  }

  pasang();
}

async function show(k, tab, pid) {
  // Tombol "+ Katalog baru" memakai halaman edit yang sama, dalam mode kosong.
  if (k === 'StudioAdminNewProduct') { k = 'StudioAdminEditProduct'; pid = null; }
  if (k === 'StudioOrder' && !pid && tab !== 'status') k = 'StudioCatalog';
  const admin = /^StudioAdmin/.test(k);
  document.body.classList.toggle('admin', admin);
  adx.hidden = !admin;
  if (addp) addp.hidden = true; // tombol #addp belum ada di index.html, jadi dicek dulu
  if (['StudioHome', 'StudioCatalog', 'StudioOrder', 'StudioAdminProducts', 'StudioAdminEditProduct'].includes(k)) await loadProducts();

  let h;
  let d = {};
  try {
    // Halaman admin dipanggil tanpa ".html", karena server menambahkannya sendiri.
    const url = admin ? '/admin/pages/' + k : '/pages/' + k + '.html';
    const r = await fetch(url, { cache: 'no-store' });
    if (r.status === 401) { location.href = '/admin/login.html'; return; }
    if (!r.ok) { console.error('Halaman gagal dimuat:', url, r.status); return; }
    h = await r.text();
    if (!admin) h = h.replace('<head>', '<head><link rel="stylesheet" href="/css/page.css"><script src="/js/page-fix.js"><\/script>');
    if (k === 'StudioAdminProducts') h = h.replace('<head>', '<head><script src="/js/adminfix.js"><\/script>');
    if (k === 'StudioAdminProducts') h = h.replace('<head>', '<head><script>(' + briefKu.toString() + ')();<\/script>');
    if (k === 'StudioAdminHome') h = h.replace('<head>', '<head><script>(' + homefixKu.toString() + ')();<\/script>');
    if (k === 'StudioHome') h = h.replace('<head>', '<head><script>(' + promofixKu.toString() + ')();<\/script>');

    if (admin) {
      const a = await fetch('/api/admin/orders', { cache: 'no-store' });
      if (a.status === 401) { location.href = '/admin/login.html'; return; }
      d = await a.json();
      h = h.replace('<head>', '<head><style>' + ADMIN_CSS + '<\/style>');
    } else if (k === 'StudioOrder' || k === 'StudioHistory') {
      const o = await fetch('/api/orders?ids=' + encodeURIComponent(MINE.join(',')), { cache: 'no-store' });
      d = { orders: await o.json() };
    }
  } catch (e) {
    console.error('Gagal memuat halaman:', e);
    return;
  }

  const p = dataUntuk(k, pid, d);
  if (p) h = h.replace('<head>', '<head><script>' + p + '<\/script>');
  f.onload = tab ? () => f.contentWindow.postMessage({ tab: tab }, '*') : null;
  f.srcdoc = h;
}

addEventListener('message', (e) => {
  if (e.source !== f.contentWindow || !e.data) return;
  const d = e.data;

  if (d.order) {
    const id = String(d.order.id);
    if (!MINE.includes(id)) {
      MINE.push(id);
      try { localStorage.setItem('bls_mine', JSON.stringify(MINE)); } catch (x) {}
      api('POST', '/api/orders', d.order);
    }
  } else if (d.comment) {
    CM.push(d.comment);
    api('POST', '/api/comments', d.comment);
  } else if (d.st) {
    api('PATCH', '/api/admin/orders/' + encodeURIComponent(d.st.id) + '/status', { status: d.st.s });
  } else if (d.qris !== undefined) {
    QR = d.qris;
    api('PUT', '/api/admin/qris', { qris: d.qris });
  } else if (d.words) {
    W[d.words.id] = d.words.words;
    PR.forEach((p) => { if (p.id == d.words.id) p.words = d.words.words; });
    api('PUT', '/api/admin/words', { id: d.words.id, words: d.words.words });
  } else if (d.go) {
    show(B(d.go), /#status/.test(d.go) ? 'status' : null, d.product);
  }
});

adx.onclick = async () => {
  await api('POST', '/api/admin/logout');
  location.hash = '';
  show('StudioHome');
};

async function init() {
  try {
    const s = await (await fetch('/api/settings', { cache: 'no-store' })).json();
    QR = s.qris || '';
    W = s.words || {};
  } catch (e) { console.error('Gagal memuat pengaturan:', e); }
  try {
    CM = await (await fetch('/api/comments', { cache: 'no-store' })).json();
  } catch (e) { console.error('Gagal memuat komentar:', e); }
  await loadProducts();
  show(location.hash === '#admin' ? 'StudioAdmin' : 'StudioHome');
}

init();