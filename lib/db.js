// lib/db.js
// Database MySQL/MariaDB (XAMPP/Laragon) atau TiDB Cloud (MySQL-compatible).
// Pengaturan diambil dari .env: DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, DB_SSL.
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const CONF = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
};
// TiDB Cloud mewajibkan koneksi terenkripsi. Di Laragon, biarkan DB_SSL kosong.
if (process.env.DB_SSL === 'true') {
  CONF.ssl = { minVersion: 'TLSv1.2', rejectUnauthorized: true };
}
const DB_NAME = process.env.DB_NAME || 'nini_things';

let pool = null;

// Tabel yang dibuat versi lama bisa kekurangan kolom (misalnya sort_order atau created_at),
// karena CREATE TABLE IF NOT EXISTS tidak mengubah tabel yang sudah ada. Kolom yang kurang
// ditambahkan otomatis berdasarkan lib/schema.sql.
async function perbaikiKolom() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  for (const stmt of sql.split(';').map((s) => s.trim()).filter(Boolean)) {
    const m = stmt.match(/CREATE TABLE IF NOT EXISTS\s+(\w+)\s*\(([\s\S]*)\)\s*ENGINE/i);
    if (!m) continue;
    const tabel = m[1];
    const ada = (await rows(
      'SELECT COLUMN_NAME AS nama FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?',
      [tabel]
    )).map((r) => r.nama);
    for (const baris of m[2].split(/,\s*\n/)) {
      const b = baris.trim();
      if (!b || /^(PRIMARY|KEY|UNIQUE|INDEX|CONSTRAINT|FOREIGN)\b/i.test(b)) continue;
      const kolom = b.match(/^`?(\w+)`?\s+(.+)$/s);
      if (!kolom || ada.includes(kolom[1])) continue;
      const definisi = kolom[2].replace(/\s+PRIMARY KEY/i, '').replace(/\s+AUTO_INCREMENT/i, '').trim();
      await pool.query('ALTER TABLE `' + tabel + '` ADD COLUMN `' + kolom[1] + '` ' + definisi);
      console.log('Kolom ' + kolom[1] + ' ditambahkan ke tabel ' + tabel + '.');
    }
  }
}

async function init() {
  if (pool) return;
  // 1. Buat database kalau belum ada. Di TiDB Cloud, database biasanya sudah dibuat manual,
  //    jadi kalau perintah ini ditolak, server tetap dilanjutkan.
  const boot = await mysql.createConnection(CONF);
  try {
    await boot.query('CREATE DATABASE IF NOT EXISTS `' + DB_NAME + '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
  } catch (e) {
    console.log('Lewati CREATE DATABASE (database dianggap sudah ada):', e.message);
  } finally {
    await boot.end();
  }

  // 2. Buat pool koneksi ke database tersebut.
  pool = mysql.createPool({ ...CONF, database: DB_NAME, charset: 'utf8mb4', connectionLimit: 10 });

  // 3. Buat tabel dari lib/schema.sql, satu statement per titik koma.
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  for (const stmt of sql.split(';').map((s) => s.trim()).filter(Boolean)) {
    await pool.query(stmt);
  }

  // 3b. Lengkapi kolom yang kurang pada tabel lama.
  await perbaikiKolom();

  // 4. Isi katalog awal (dari public/js/products.js) kalau tabel produk masih kosong.
  await seedProducts();
}

const rows = async (sql, params) => (await pool.query(sql, params))[0];
const one = async (sql, params) => (await rows(sql, params))[0] || null;

// ---------- Admin ----------
const getAdmin = () => one('SELECT username, hash FROM admin WHERE id = 1');

async function saveAdmin(username, hash) {
  await pool.query(
    'INSERT INTO admin (id, username, hash) VALUES (1, ?, ?) ON DUPLICATE KEY UPDATE username = VALUES(username), hash = VALUES(hash)',
    [username, hash]
  );
}

// ---------- Pesanan ----------
async function addOrder(o) {
  await pool.query('INSERT IGNORE INTO orders (id, data) VALUES (?, ?)', [String(o.id), JSON.stringify(o)]);
}

// Hanya pesanan dengan ID yang diminta (dipakai pengunjung untuk pesanannya sendiri).
async function ordersByIds(ids) {
  if (!ids.length) return [];
  const r = await rows('SELECT data FROM orders WHERE id IN (?) ORDER BY created_at', [ids]);
  return r.map((x) => JSON.parse(x.data));
}

// Semua pesanan beserta status, untuk admin.
async function allOrders() {
  const r = await rows('SELECT id, data, status FROM orders ORDER BY created_at');
  const st = {};
  const orders = r.map((x) => { st[x.id] = x.status; return JSON.parse(x.data); });
  return { orders, st };
}

async function setStatus(id, status) {
  const [res] = await pool.query('UPDATE orders SET status = ? WHERE id = ?', [status, String(id)]);
  return res.affectedRows > 0;
}

// Hapus satu pesanan berdasarkan ID-nya. Mengembalikan true kalau ada yang terhapus.
async function deleteOrder(id) {
  const [res] = await pool.query('DELETE FROM orders WHERE id = ?', [String(id)]);
  return res.affectedRows > 0;
}

// ---------- Komentar ----------
async function addComment(c) {
  await pool.query('INSERT INTO comments (data) VALUES (?)', [JSON.stringify(c)]);
}

async function allComments() {
  return (await rows('SELECT data FROM comments ORDER BY id')).map((x) => JSON.parse(x.data));
}

// ---------- Pengaturan (QRIS, kata-kata produk) ----------
async function getSetting(key, fallback) {
  const r = await one('SELECT setting_value FROM settings WHERE setting_key = ?', [key]);
  return r ? JSON.parse(r.setting_value) : fallback;
}

async function setSetting(key, value) {
  await pool.query(
    'INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)',
    [key, JSON.stringify(value)]
  );
}

// ---------- Produk (katalog) ----------
const keProduk = (r) => JSON.parse(r.data);

async function listProducts() {
  return (await rows('SELECT data FROM products ORDER BY sort_order, created_at')).map(keProduk);
}

async function getProduct(id) {
  const r = await one('SELECT data FROM products WHERE id = ?', [String(id)]);
  return r ? keProduk(r) : null;
}

async function addProduct(p) {
  const r = await one('SELECT COALESCE(MAX(sort_order), 0) + 1 AS n FROM products');
  await pool.query('INSERT INTO products (id, data, sort_order) VALUES (?, ?, ?)', [String(p.id), JSON.stringify(p), r.n]);
}

async function updateProduct(id, p) {
  await pool.query('UPDATE products SET data = ? WHERE id = ?', [JSON.stringify(p), String(id)]);
}

// Katalog awal diambil dari public/js/products.js, hanya sekali saat tabel masih kosong.
async function seedProducts() {
  const r = await one('SELECT COUNT(*) AS n FROM products');
  if (r.n > 0) return;
  let seed = [];
  try {
    const kode = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'products.js'), 'utf8');
    const ctx = { window: {} };
    require('vm').runInNewContext(kode, ctx);
    seed = ctx.window.__PRODUCTS_SEED || [];
  } catch (e) {
    console.error('Katalog awal gagal dibaca dari public/js/products.js:', e.message);
  }
  for (let i = 0; i < seed.length; i++) {
    await pool.query('INSERT IGNORE INTO products (id, data, sort_order) VALUES (?, ?, ?)', [String(seed[i].id), JSON.stringify(seed[i]), i + 1]);
  }
  if (seed.length) console.log('Katalog awal dimasukkan ke database (' + seed.length + ' produk).');
}

async function close() {
  if (pool) await pool.end();
  pool = null;
}

module.exports = {
  init, close,
  getAdmin, saveAdmin,
  addOrder, ordersByIds, allOrders, setStatus, deleteOrder,
  addComment, allComments,
  getSetting, setSetting,
  listProducts, getProduct, addProduct, updateProduct,
};