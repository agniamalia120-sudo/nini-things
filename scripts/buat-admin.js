// scripts/buat-admin.js
// Pemakaian: node scripts/buat-admin.js Agni
// Kode diketik sendiri (tidak terlihat), lalu disimpan ke database sebagai hash.

require('dotenv').config();
const readline = require('readline');
const bcrypt = require('bcrypt');
const db = require('../lib/db');

// Membaca input tanpa menampilkan ketikan.
function tanyaSembunyi(pertanyaan) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    let sembunyi = true;
    rl._writeToOutput = (s) => { if (!sembunyi) process.stdout.write(s); };
    process.stdout.write(pertanyaan);
    rl.question('', (jawaban) => {
      sembunyi = false;
      process.stdout.write('\n');
      rl.close();
      resolve(jawaban);
    });
  });
}

async function main() {
  const username = (process.argv[2] || '').trim().toLowerCase();
  if (!username) {
    console.error('Pemakaian: node scripts/buat-admin.js <nama>');
    process.exit(1);
  }

  const kode = await tanyaSembunyi('Kode untuk ' + username + ' (tidak terlihat): ');
  if (kode.length < 4) {
    console.error('Kode minimal 4 karakter.');
    process.exit(1);
  }

  try {
    const hash = await bcrypt.hash(kode, 12);
    await db.init();                    // buka koneksi dulu
    await db.saveAdmin(username, hash); // baru simpan
    await db.close();
    console.log('Akun admin "' + username + '" tersimpan di database. Kode hanya disimpan dalam bentuk hash.');
  } catch (err) {
    console.error('Gagal menyimpan ke database:', err.message);
    console.error('Pastikan MySQL di Laragon sudah menyala dan isi DB_* di .env sudah benar.');
    process.exit(1);
  }
}

main();