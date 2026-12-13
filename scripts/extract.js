// scripts/extract.js
// Pemakaian: node scripts/extract.js /path/ke/Nini_Things___Demo.html
// Memecah file demo satu-HTML menjadi file-file terpisah sesuai fungsinya.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const src = process.argv[2];
if (!src) {
  console.error('Pemakaian: node scripts/extract.js <file-demo.html>');
  process.exit(1);
}

const root = path.join(__dirname, '..');
const pub = path.join(root, 'public');
const priv = path.join(root, 'private', 'admin');
const html = fs.readFileSync(src, 'utf8');
const lines = html.split('\n');

// 1. Jalankan skrip demo di sandbox kosong agar objek D (halaman) dan PR (produk) terbaca.
const code = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
const any = new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : any),
  set: () => true,
  apply: () => any,
  construct: () => any,
});
const ctx = vm.createContext({
  document: any, localStorage: any, sessionStorage: any, crypto: any,
  location: { hash: '' }, addEventListener() {}, console,
});
ctx.window = ctx;
try {
  vm.runInContext('globalThis.__export = () => ({ D: D, PR: PR });\n' + code, ctx, { filename: 'demo' });
} catch (e) {
  // Bagian akhir skrip demo (tampilan shell) memang gagal di sandbox; data halaman sudah terbaca.
  console.warn('Catatan: skrip demo berhenti di bagian shell (' + e.message + '). Data halaman tetap diambil.');
}
const { D, PR } = ctx.__export();

const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  console.log('  dibuat:', path.relative(root, file));
};

// 2. Halaman: admin ke private/ (tidak pernah dikirim tanpa login), sisanya ke public/pages/.
for (const [key, page] of Object.entries(D)) {
  if (key === 'StudioLogin') continue; // diganti dengan public/admin/login.html
  const dest = key.startsWith('StudioAdmin')
    ? path.join(priv, key + '.html')
    : path.join(pub, 'pages', key + '.html');
  write(dest, page);
}

// 3. Data produk (katalog) untuk shell.
write(path.join(pub, 'js', 'products.js'), 'window.__PRODUCTS_SEED = ' + JSON.stringify(PR) + ';\n');

// 4. Fungsi ph() untuk gambar sampul produk (baris 14-17 di file demo).
const cover = lines.slice(13, 17).join('\n');
new Function(cover); // gagal di sini kalau potongannya tidak utuh
write(path.join(pub, 'js', 'cover.js'), cover + '\n');

// 5. CSS dari blok <style>.
const css = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
write(path.join(pub, 'css', 'style.css'), css.replace(/\}/g, '}\n'));

console.log('\nSelesai. Halaman admin ada di private/ dan tidak bisa diakses tanpa login.');
