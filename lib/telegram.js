// lib/telegram.js
// Mengirim konfirmasi pesanan dan bukti pembayaran ke Telegram admin lewat bot.
// Isi TELEGRAM_BOT_TOKEN dan TELEGRAM_CHAT_ID di .env (lihat scripts/cek-telegram.js).
const rateLimit = require('express-rate-limit');

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const bersih = (v, maks) => String(v == null ? '' : v).replace(/[<>"'`&]/g, '').trim().slice(0, maks);
const ID_OK = /^[A-Za-z0-9-]{1,40}$/;

// Pesanan yang sudah dikirim ke admin (supaya tidak terkirim dua kali dan bukti hanya untuk pesanan nyata).
const terkirim = new Map(); // id -> jumlah bukti yang sudah dikirim
function catat(id) {
  if (terkirim.size > 5000) terkirim.delete(terkirim.keys().next().value);
  terkirim.set(id, 0);
}

function siap() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
}

async function panggil(metode, isi) {
  try {
    const r = await fetch('https://api.telegram.org/bot' + process.env.TELEGRAM_BOT_TOKEN + '/' + metode, {
      method: 'POST',
      headers: isi instanceof FormData ? {} : { 'Content-Type': 'application/json' },
      body: isi instanceof FormData ? isi : JSON.stringify(isi),
      signal: AbortSignal.timeout(15000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) {
      console.error('Telegram gagal (' + metode + '):', j.description || r.status);
      return false;
    }
    return true;
  } catch (e) {
    console.error('Telegram error (' + metode + '):', e.message);
    return false;
  }
}

function register(app, ok) {
  const batas = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Terlalu banyak permintaan. Coba lagi beberapa menit lagi.' },
  });

  // Konfirmasi pesanan: kode, produk, kontak, rincian, wording, total.
  app.post('/api/telegram/pesan', batas, ok(async (req, res) => {
    const b = isObj(req.body) ? req.body : {};
    const id = String(b.id == null ? '' : b.id);
    if (!ID_OK.test(id)) return res.status(400).json({ error: 'Kode pesanan tidak valid.' });
    if (terkirim.has(id)) return res.json({ ok: true, terkirim: true });
    if (!siap()) {
      console.warn('Telegram belum diatur: isi TELEGRAM_BOT_TOKEN dan TELEGRAM_CHAT_ID di .env');
      return res.json({ ok: true, terkirim: false });
    }
    const teks = [
      '🛒 Pesanan baru masuk',
      '',
      'Kode Pesanan : ' + id,
      'Produk       : ' + bersih(b.name, 120),
      'Kontak       : ' + bersih(b.kontak, 80) + ' (Telegram)',
      'Rincian      : ' + bersih(b.rincian, 300),
      '',
      String(b.wording == null ? '' : b.wording).slice(0, 2500),
      '',
      'Total        : ' + bersih(b.total, 30) + ' (QRIS)',
      'Status       : Menunggu verifikasi pembayaran',
    ].join('\n');
    const berhasil = await panggil('sendMessage', {
      chat_id: process.env.TELEGRAM_CHAT_ID,
      text: teks.slice(0, 4000),
      disable_web_page_preview: true,
    });
    if (berhasil) catat(id);
    res.json({ ok: true, terkirim: berhasil });
  }));

  // Bukti pembayaran: gambar (data URL JPG/PNG/WebP) dikirim sebagai foto ke admin.
  app.post('/api/telegram/bukti', batas, ok(async (req, res) => {
    const b = isObj(req.body) ? req.body : {};
    const id = String(b.id == null ? '' : b.id);
    if (!ID_OK.test(id) || !terkirim.has(id)) {
      return res.status(400).json({ error: 'Kirim konfirmasi pesanan dulu sebelum mengirim bukti.' });
    }
    if (terkirim.get(id) >= 3) return res.status(400).json({ error: 'Bukti untuk pesanan ini sudah terkirim.' });
    const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.foto || ''));
    if (!m || m[2].length > 4000000) return res.status(400).json({ error: 'Bukti harus berupa gambar JPG, PNG, atau WebP.' });
    if (!siap()) return res.json({ ok: true, terkirim: false });

    const form = new FormData();
    form.append('chat_id', process.env.TELEGRAM_CHAT_ID);
    form.append('caption', 'Bukti pembayaran untuk pesanan ' + id);
    form.append('photo', new Blob([Buffer.from(m[2], 'base64')], { type: 'image/' + m[1] }), 'bukti.' + (m[1] === 'jpeg' ? 'jpg' : m[1]));
    const berhasil = await panggil('sendPhoto', form);
    if (berhasil) terkirim.set(id, terkirim.get(id) + 1);
    res.json({ ok: true, terkirim: berhasil });
  }));
}

module.exports = { register };