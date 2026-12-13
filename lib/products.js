// lib/products.js
// Katalog produk, jenis katalog (Web, PPT, dan jenis baru), dan tipe per jenis.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const db = require('./db');

const JENIS_AWAL = ['Web', 'PPT'];
const TIPE_AWAL = ['Mensive', 'Confess', 'Birthday'];
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);

async function ambilJenis() {
  const j = await db.getSetting('jenis', null);
  return Array.isArray(j) && j.length ? j : JENIS_AWAL.slice();
}

async function ambilTipe() {
  const jenis = await ambilJenis();
  const simpan = await db.getSetting('types', {});
  const hasil = {};
  jenis.forEach((j) => {
    hasil[j] = simpan && Array.isArray(simpan[j]) ? simpan[j] : TIPE_AWAL.slice();
  });
  return hasil;
}

// Katalog awal dari public/js/products.js. Hanya menambah katalog yang id-nya belum ada di database.
function bacaKatalogAwal() {
  try {
    const kode = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'products.js'), 'utf8');
    const ctx = { window: {} };
    vm.runInNewContext(kode, ctx);
    return Array.isArray(ctx.window.__PRODUCTS_SEED) ? ctx.window.__PRODUCTS_SEED : [];
  } catch (e) {
    console.error('Katalog awal gagal dibaca dari public/js/products.js:', e.message);
    return [];
  }
}

async function isiKatalogAwal() {
  const seed = bacaKatalogAwal();
  let ditambah = 0;
  for (const p of seed) {
    if (!(await db.getProduct(p.id))) {
      await db.addProduct(p);
      ditambah++;
    }
  }
  return { ditambah, total: seed.length };
}

// Produk lama belum punya jenis dan tipe, jadi diberi nilai default saat dibaca.
function normal(p) {
  return Object.assign({}, p, { kind: p.kind || 'Web', tipe: p.tipe || p.cat || '' });
}

async function validasi(b, lama) {
  const pick = (key, fallback) => (b[key] === undefined && lama ? fallback : b[key]);

  const name = String(pick('name', lama ? lama.name : undefined) || '').trim().slice(0, 120);
  if (!name) return { error: 'Nama katalog wajib diisi.' };

  const hargaMentah = pick('price', lama ? lama.price : undefined);
  if (hargaMentah === undefined || hargaMentah === null || String(hargaMentah).trim() === '') {
    return { error: 'Harga wajib diisi.' };
  }
  const price = Number(hargaMentah);
  if (!Number.isFinite(price) || price < 0) return { error: 'Harga tidak valid.' };

  const url = String(pick('url', lama ? lama.url : undefined) || '').trim();
  if (url && !/^https?:\/\//.test(url)) return { error: 'Link demo harus diawali http:// atau https://' };

  const kind = String(pick('kind', lama ? lama.kind : undefined) || 'Web');
  const daftarJenis = await ambilJenis();
  if (!daftarJenis.includes(kind)) {
    return { error: 'Jenis "' + kind + '" belum ada. Tambahkan dulu lewat tombol "+ Jenis baru".' };
  }

  const tipe = String(pick('tipe', lama ? lama.tipe : undefined) || '').trim().slice(0, 40);
  const daftarTipe = await ambilTipe();
  if (!daftarTipe[kind].includes(tipe)) {
    return { error: 'Tipe "' + tipe + '" belum ada untuk ' + kind + '. Tambahkan dulu lewat tombol "+ Tipe ' + kind + '".' };
  }

  let photo = lama ? (lama.photo || '') : '';
  if (b.photo !== undefined) {
    const isi = String(b.photo || '');
    if (isi === '') photo = '';
    else if (/^data:image\/(jpeg|png|webp);base64,/.test(isi) && isi.length <= 3000000) photo = isi;
    else return { error: 'Foto harus JPG, PNG, atau WebP, maksimal sekitar 2 MB.' };
  }

  return {
    data: {
      name,
      cat: tipe,
      emoji: String(pick('emoji', lama ? lama.emoji : undefined) || '💌').trim().slice(0, 8),
      url,
      desc: String(pick('desc', lama ? lama.desc : undefined) || '').trim().slice(0, 500),
      price,
      kind,
      tipe,
      photo,
    },
  };
}

const PROMO_AWAL = [
  { id: 'pr1', label: 'Mensive Special', title: '20% Off Custom Web', desc: '', icon: '💌', aktif: true },
  { id: 'pr2', label: 'Bundle Hemat', title: 'PPT + Web Custom', desc: '', icon: '🎁', aktif: true },
];

const teksPromo = (x, maks) => String(x === undefined || x === null ? '' : x).trim().slice(0, maks);

async function ambilPromo() {
  const p = await db.getSetting('promos', null);
  return Array.isArray(p) ? p : PROMO_AWAL.map((x) => Object.assign({}, x));
}

function bersihkanPromo(daftar) {
  if (!Array.isArray(daftar)) return { error: 'Data promo tidak valid.' };
  if (daftar.length > 12) return { error: 'Maksimal 12 promo.' };
  const hasil = [];
  for (const x of daftar) {
    const item = {
      id: teksPromo(x && x.id, 40) || 'pr' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      label: teksPromo(x && x.label, 40),
      title: teksPromo(x && x.title, 80),
      desc: teksPromo(x && x.desc, 160),
      icon: teksPromo(x && x.icon, 8) || '🎁',
      aktif: !(x && x.aktif === false),
    };
    if (!item.title) return { error: 'Judul promo wajib diisi.' };
    hasil.push(item);
  }
  return { data: hasil };
}

function register(app, ok, requireAdmin) {
  app.get('/api/products', ok(async (req, res) => {
    let daftar = await db.listProducts();
    if (!daftar.length) {
      await isiKatalogAwal();
      daftar = await db.listProducts();
    }
    res.json(daftar.map(normal));
  }));

  // Isi ulang katalog awal dari demo (hanya yang belum ada). Dipakai dari halaman admin.
  app.post('/api/admin/isi-katalog-awal', requireAdmin, ok(async (req, res) => {
    res.json(Object.assign({ ok: true }, await isiKatalogAwal()));
  }));

  // Jenis dan tipe per jenis, misalnya { Web: [...], PPT: [...] }.
  app.get('/api/admin/types', requireAdmin, ok(async (req, res) => {
    res.json(await ambilTipe());
  }));

  // Tambah jenis baru (contoh: Video). Tipe awalnya ikut dibuat.
  app.post('/api/admin/jenis', requireAdmin, ok(async (req, res) => {
    const b = isObj(req.body) ? req.body : {};
    const nama = String(b.name || '').trim().slice(0, 40);
    if (!nama) return res.status(400).json({ error: 'Nama jenis wajib diisi.' });
    const jenis = await ambilJenis();
    if (jenis.some((x) => x.toLowerCase() === nama.toLowerCase())) {
      return res.status(400).json({ error: 'Jenis "' + nama + '" sudah ada.' });
    }
    jenis.push(nama);
    await db.setSetting('jenis', jenis);
    await db.setSetting('types', await ambilTipe());
    res.json(await ambilTipe());
  }));

  // Tambah tipe ke satu jenis (contoh: Anniversary untuk Web).
  app.post('/api/admin/types', requireAdmin, ok(async (req, res) => {
    const b = isObj(req.body) ? req.body : {};
    const kind = String(b.kind || '');
    const nama = String(b.name || '').trim().slice(0, 40);
    const jenis = await ambilJenis();
    if (!jenis.includes(kind)) return res.status(400).json({ error: 'Jenis tidak dikenal.' });
    if (!nama) return res.status(400).json({ error: 'Nama tipe wajib diisi.' });
    const t = await ambilTipe();
    if (!t[kind].some((x) => x.toLowerCase() === nama.toLowerCase())) t[kind].push(nama);
    await db.setSetting('types', t);
    res.json(t);
  }));

  app.post('/api/admin/products', requireAdmin, ok(async (req, res) => {
    const v = await validasi(isObj(req.body) ? req.body : {}, null);
    if (v.error) return res.status(400).json({ error: v.error });
    const produk = Object.assign({
      id: 'p' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'),
      words: [],
    }, v.data);
    await db.addProduct(produk);
    res.json({ ok: true, product: normal(produk) });
  }));

  app.put('/api/admin/products/:id', requireAdmin, ok(async (req, res) => {
    const lama = await db.getProduct(req.params.id);
    if (!lama) return res.sendStatus(404);
    const v = await validasi(isObj(req.body) ? req.body : {}, normal(lama));
    if (v.error) return res.status(400).json({ error: v.error });
    const diubah = Object.assign({}, lama, v.data);
    await db.updateProduct(req.params.id, diubah);
    res.json({ ok: true, product: normal(diubah) });
  }));

  // ---------- Promo beranda ----------
  // Publik: hanya promo yang aktif, dipakai halaman beranda.
  app.get('/api/promos', ok(async (req, res) => {
    res.json((await ambilPromo()).filter((p) => p.aktif !== false));
  }));

  // Admin: semua promo, termasuk yang nonaktif.
  app.get('/api/admin/promos', requireAdmin, ok(async (req, res) => {
    res.json(await ambilPromo());
  }));

  // Admin: simpan seluruh daftar promo sekaligus.
  app.put('/api/admin/promos', requireAdmin, ok(async (req, res) => {
    const b = isObj(req.body) ? req.body : {};
    const v = bersihkanPromo(b.promos);
    if (v.error) return res.status(400).json({ error: v.error });
    await db.setSetting('promos', v.data);
    res.json({ ok: true, promos: v.data });
  }));

}

module.exports = { register };