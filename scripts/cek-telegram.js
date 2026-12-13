// scripts/cek-telegram.js
// Pemakaian:
//   node scripts/cek-telegram.js        -> menampilkan Chat ID kamu (setelah kamu kirim pesan ke bot)
//   node scripts/cek-telegram.js tes    -> mengirim pesan tes ke TELEGRAM_CHAT_ID

require('dotenv').config();

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error('TELEGRAM_BOT_TOKEN belum diisi di .env');
  process.exit(1);
}
const api = (metode, body) =>
  fetch('https://api.telegram.org/bot' + token + '/' + metode, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  }).then((r) => r.json());

async function main() {
  if (process.argv[2] === 'tes') {
    const chat = process.env.TELEGRAM_CHAT_ID;
    if (!chat) {
      console.error('TELEGRAM_CHAT_ID belum diisi di .env. Jalankan dulu tanpa "tes" untuk melihat Chat ID.');
      process.exit(1);
    }
    const j = await api('sendMessage', { chat_id: chat, text: '✅ Tes dari Nini Things: notifikasi pesanan sudah tersambung.' });
    console.log(j.ok ? 'Berhasil. Cek Telegram kamu.' : 'Gagal: ' + j.description);
    return;
  }

  const j = await api('getUpdates');
  if (!j.ok) {
    console.error('Gagal: ' + j.description + ' (cek lagi token di .env)');
    process.exit(1);
  }
  const chats = new Map();
  for (const u of j.result) {
    const c = (u.message || u.edited_message || {}).chat;
    if (c) chats.set(c.id, c);
  }
  if (!chats.size) {
    console.log('Belum ada pesan masuk ke bot. Buka bot kamu di Telegram, tekan Start / kirim "halo", lalu jalankan skrip ini lagi.');
    return;
  }
  console.log('Isi TELEGRAM_CHAT_ID di .env dengan salah satu angka ini:\n');
  for (const c of chats.values()) {
    console.log('  ' + c.id + '   (' + [c.first_name, c.last_name, c.username && '@' + c.username].filter(Boolean).join(' ') + ')');
  }
}

main().catch((e) => { console.error('Error:', e.message); process.exit(1); });