// server.js
require('dotenv').config();
const express = require('express');
const session = require('express-session');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcrypt');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const db = require('./lib/db');

const PORT = process.env.PORT || 3000;
const isProd = process.env.NODE_ENV === 'production';
const ADMIN_DIR = path.join(__dirname, 'private', 'admin');

if (!process.env.SESSION_SECRET) {
  console.warn('PERINGATAN: SESSION_SECRET belum diisi di .env. Sesi hilang setiap server restart.');
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // aktifkan kalau di belakang proxy/hosting
app.use(express.json({ limit: '5mb' })); // 5mb: QRIS dan foto katalog bisa berupa gambar

app.use(session({
  name: 'sid',
  secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,              // tidak bisa dibaca JavaScript (termasuk lewat F12 > Console)
    secure: isProd,              // hanya lewat HTTPS di production
    sameSite: 'strict',          // mencegah CSRF lintas situs
    maxAge: 2 * 60 * 60 * 1000,  // 2 jam
  },
}));

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
// Membungkus handler async agar error dilempar ke error handler, bukan membuat server crash.
const ok = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ---------- Login admin ----------
const gagal = new Map(); // nama -> { n, sampai }
const MAKS_GAGAL = 5;
const KUNCI_MS = 15 * 60 * 1000;

const batasLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.' },
});

app.post('/api/admin/login', batasLogin, ok(async (req, res) => {
  const body = isObj(req.body) ? req.body : {};
  const username = String(body.username || '').trim().toLowerCase();
  const code = String(body.code || '');
  const rec = gagal.get(username);

  if (rec && rec.sampai > Date.now()) {
    return res.status(429).json({ error: 'Akun dikunci sementara. Coba lagi nanti.' });
  }

  const admin = await db.getAdmin();
  const cocok = !!admin && admin.username === username && code.length > 0
    && await bcrypt.compare(code, admin.hash);

  if (!cocok) {
    const n = (rec ? rec.n : 0) + 1;
    gagal.set(username, { n, sampai: n >= MAKS_GAGAL ? Date.now() + KUNCI_MS : 0 });
    return res.status(401).json({ error: 'Nama atau kode salah.' });
  }

  gagal.delete(username);
  req.session.regenerate((err) => { // sesi baru setiap login (mencegah session fixation)
    if (err) return res.status(500).json({ error: 'Gagal membuat sesi.' });
    req.session.admin = admin.username;
    res.json({ ok: true });
  });
}));

app.post('/api/admin/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('sid');
    res.json({ ok: true });
  });
});

function requireAdmin(req, res, next) {
  if (req.session && req.session.admin) return next();
  res.status(401).json({ error: 'Perlu login.' });
}

// ---------- API publik ----------
app.get('/api/settings', ok(async (req, res) => {
  res.json({ qris: await db.getSetting('qris', ''), words: await db.getSetting('words', {}) });
}));

app.get('/api/comments', ok(async (req, res) => res.json(await db.allComments())));

app.post('/api/comments', ok(async (req, res) => {
  if (!isObj(req.body)) return res.sendStatus(400);
  await db.addComment(req.body);
  res.json({ ok: true });
}));

app.post('/api/orders', ok(async (req, res) => {
  if (!isObj(req.body) || req.body.id === undefined) return res.sendStatus(400);
  await db.addOrder(req.body);
  res.json({ ok: true });
}));

// Pengunjung hanya bisa mengambil pesanan yang ID-nya ia minta (disimpan di browsernya sendiri).
app.get('/api/orders', ok(async (req, res) => {
  const ids = String(req.query.ids || '').split(',').filter(Boolean).slice(0, 50);
  res.json(await db.ordersByIds(ids));
}));

// ---------- Katalog produk dan tipe (lib/products.js) ----------
// Berisi GET /api/products, GET dan POST /api/admin/types, POST dan PUT /api/admin/products.
require('./lib/products').register(app, ok, requireAdmin);

// ---------- Telegram (lib/telegram.js) ----------
// Berisi POST /api/telegram/pesan dan POST /api/telegram/bukti.
require('./lib/telegram').register(app, ok);

// ---------- API admin (wajib login) ----------
app.get('/api/admin/orders', requireAdmin, ok(async (req, res) => res.json(await db.allOrders())));

app.patch('/api/admin/orders/:id/status', requireAdmin, ok(async (req, res) => {
  await db.setStatus(req.params.id, String((isObj(req.body) && req.body.status) || ''));
  res.json({ ok: true });
}));

app.put('/api/admin/qris', requireAdmin, ok(async (req, res) => {
  await db.setSetting('qris', String((isObj(req.body) && req.body.qris) || ''));
  res.json({ ok: true });
}));

app.put('/api/admin/words', requireAdmin, ok(async (req, res) => {
  const { id, words } = isObj(req.body) ? req.body : {};
  if (!id || id === '__proto__') return res.sendStatus(400);
  const semua = await db.getSetting('words', {});
  semua[id] = words;
  await db.setSetting('words', semua);
  res.json({ ok: true });
}));

// ---------- Hapus riwayat pesanan (admin) ----------
app.delete('/api/admin/orders/:id', requireAdmin, ok(async (req, res) => {
  const hapus = await db.deleteOrder(req.params.id);
  if (!hapus) return res.sendStatus(404);
  res.json({ ok: true });
}));

// ---------- Halaman admin: hanya dikirim setelah login ----------
app.get('/admin/pages/:name', requireAdmin, (req, res) => {
  if (!/^Studio[A-Za-z]+$/.test(req.params.name)) return res.sendStatus(404);
  const file = path.join(ADMIN_DIR, req.params.name + '.html');
  if (!fs.existsSync(file)) return res.sendStatus(404);
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(file);
});

// ---------- File publik (shell, halaman user, login) ----------
// private/ tidak ada di folder public, jadi tidak bisa diakses lewat URL.
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Terjadi kesalahan di server.' });
});

db.init()
  .then(() => app.listen(PORT, () => console.log('Server jalan di http://localhost:' + PORT)))
  .catch((err) => {
    console.error('Gagal konek ke database:', err.message);
    console.error('Pastikan MySQL di XAMPP/Laragon sudah dinyalakan dan isi DB_* di .env sudah benar.');
    process.exit(1);
  });