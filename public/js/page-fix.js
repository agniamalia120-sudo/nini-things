// public/js/page-fix.js
// Dimuat di dalam halaman user lewat shell.
document.addEventListener('DOMContentLoaded', function () {

  // Helper bersama.
  var UTAMA = 'border:0;border-radius:999px;padding:9px 14px;font:600 13px Poppins,system-ui,Arial,sans-serif;cursor:pointer;background:#B84B72;color:#fff';
  var KEDUA = 'border:1px solid #B84B72;border-radius:999px;padding:8px 13px;font:600 13px Poppins,system-ui,Arial,sans-serif;cursor:pointer;background:#fff;color:#B84B72';
  var dataStruk = null;

  // Komentar dicatat per pesanan (kode NT-xxxx), supaya pesanan baru tetap minta komentar.
  function kunciKomen() { return 'bls_komen_' + (dataStruk ? dataStruk.kode : 'baru'); }
  function sudahKomen() { try { return !!localStorage.getItem(kunciKomen()); } catch (e) { return false; } }
  function tandaiKomen() { try { localStorage.setItem(kunciKomen(), String(Date.now())); } catch (e) {} }

  // 1. Hapus status bar palsu "9:41" dari desain demo (hanya barisnya, tidak navigasi).
  var jam = Array.prototype.find.call(document.querySelectorAll('span'), function (s) {
    return s.textContent.trim() === '9:41';
  });
  if (jam && jam.parentElement && !jam.parentElement.querySelector('nav, a[href]')) {
    jam.parentElement.remove();
  }

  // 2. Riwayat: status pesanan tidak ditampilkan lagi, karena komunikasi dilakukan lewat Telegram.
  if (document.body && document.body.innerText.indexOf('Riwayat Pesanan') !== -1) {
    var STATUS_RE = /\s*[·•|\-]?\s*(Menunggu pembayaran|Cek Bayar|Konfirmasi Bayar|Sedang Dikerjakan|Kirim Link Hasil|Selesai)\b/gi;
    var jalan = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    var simpul = [];
    while (jalan.nextNode()) simpul.push(jalan.currentNode);
    simpul.forEach(function (tn) {
      var asli = tn.nodeValue;
      var baru = asli.replace(STATUS_RE, '');
      if (baru !== asli) {
        tn.nodeValue = baru;
        var induk = tn.parentElement;
        if (induk && !induk.textContent.trim()) induk.style.display = 'none';
      }
    });
    simpul.forEach(function (tn) {
      if (tn.nodeValue && tn.nodeValue.indexOf('Pantau progres') !== -1) {
        tn.nodeValue = tn.nodeValue.replace(/Pantau progres[^\n]*/, 'Daftar pesanan kamu');
      }
    });
  }

  // 3. Foto di langkah 2: wajib link Google Drive.
  var fotoInput = document.querySelector('input[placeholder*="drive.google.com"]');
  var nextBtn = document.getElementById('next-step-btn');
  // Kolom harus berisi link Google Drive. Nama foto (foto1.jpg dst) boleh ditulis, tapi tidak wajib.
  function fotoSesuai(v) {
    var s = String(v || '');
    var link = s.match(/(https?:\/\/)?drive\.google\.com\/\S+/gi) || [];
    if (!link.length) return false;
    var sisa = s.replace(/(https?:\/\/)?drive\.google\.com\/\S+/gi, '')
      .replace(/foto\d*(\.(jpg|jpeg|png))?/gi, '')
      .replace(/[\s,;:\-]+/g, '');
    return sisa.length === 0;
  }
  function langkahSekarang() {
    var lbl = document.getElementById('step-label');
    return lbl ? lbl.textContent.trim() : '';
  }
  if (fotoInput && nextBtn) {
    fotoInput.placeholder = 'https://drive.google.com/...';
    var keterangan = document.createElement('div');
    keterangan.textContent = 'Isi dengan link Google Drive. Boleh diberi nama foto di depannya, contoh: foto1.jpg https://drive.google.com/..., foto2.jpg https://drive.google.com/...';
    keterangan.setAttribute('style', 'font:12px/1.5 Poppins,system-ui,Arial,sans-serif;color:#6b5a66;margin-top:4px');
    var pesanSalah = document.createElement('div');
    pesanSalah.setAttribute('style', 'font:12px/1.5 Poppins,system-ui,Arial,sans-serif;color:#B84B72;margin-top:4px;display:none');
    fotoInput.insertAdjacentElement('afterend', keterangan);
    keterangan.insertAdjacentElement('afterend', pesanSalah);
    nextBtn.addEventListener('click', function (e) {
      if (langkahSekarang().indexOf('Step 2') !== 0) return;
      if (fotoSesuai(fotoInput.value)) { pesanSalah.style.display = 'none'; return; }
      e.preventDefault();
      e.stopImmediatePropagation();
      pesanSalah.textContent = 'Link foto belum sesuai. Isi dengan link Google Drive.';
      pesanSalah.style.display = 'block';
      fotoInput.focus();
    }, true);
  }

  // 4. Form komentar di beranda: nama wajib diisi sendiri, tidak diisi otomatis.
  var kirimKomen = document.getElementById('cm-send');
  if (kirimKomen) {
    var namaKomen = document.getElementById('cm-name');
    var teksKomen = document.getElementById('cm-text');
    var pesanKomen = document.getElementById('cm-msg');
    if (namaKomen) { namaKomen.value = ''; namaKomen.placeholder = 'Nama kamu (wajib diisi)'; }
    kirimKomen.addEventListener('click', function (e) {
      var n = namaKomen ? namaKomen.value.trim() : '';
      var t = teksKomen ? teksKomen.value.trim() : '';
      if (!n) {
        e.stopImmediatePropagation();
        if (pesanKomen) pesanKomen.textContent = 'Isi nama kamu dulu ya.';
        return;
      }
      if (!t) {
        e.stopImmediatePropagation();
        if (pesanKomen) pesanKomen.textContent = 'Tulis komentarnya dulu ya.';
      }
    }, true);
  }

  // 5. Halaman pesanan: komentar dulu, baru tombol Telegram muncul.
  var link = document.getElementById('confirm-link');
  if (!link || document.getElementById('confirm-text')) return;

  // Order Status disembunyikan (elemennya tetap ada supaya skrip halaman tidak error).
  ['tab-order-status', 'done-btn', 'order-status-view'].forEach(function (id) {
    var e = document.getElementById(id);
    if (e) e.style.display = 'none';
  });
  // Setelah pesanan dikirim, halaman tetap di form dan tidak pindah ke tampilan status.
  if (typeof window.showOrder === 'function') window.showOrder = function () {};

  // Popup komentar. Data pesanan di halaman tidak hilang karena tidak pindah halaman.
  var bintang = 5;
  var infoKomen = null;
  var tombolIsi = null;
  var keadaanTelegram = null;

  function perbaruiTelegram() {
    var sudah = sudahKomen();
    if (sudah === keadaanTelegram) return;
    keadaanTelegram = sudah;
    link.style.display = sudah ? '' : 'none';
    if (tombolIsi) tombolIsi.style.display = sudah ? 'none' : '';
    if (infoKomen) {
      infoKomen.textContent = sudah
        ? 'Komentar sudah terkirim. Sekarang salin template dan kirim ke Telegram.'
        : 'Isi komentar dulu, baru kamu bisa kirim template ke Telegram.';
      infoKomen.style.color = sudah ? '#2e7d4f' : '#6b5a66';
    }
  }

  function bukaKomen() {
    var lapis = document.createElement('div');
    lapis.id = 'bls-komen';
    lapis.style.cssText = 'position:fixed;inset:0;background:rgba(58,35,48,.45);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;z-index:300';
    var kartu = document.createElement('div');
    kartu.style.cssText = 'background:#fff;border-radius:18px;padding:18px;width:100%;max-width:420px;max-height:90vh;overflow:auto;box-sizing:border-box;display:flex;flex-direction:column;gap:12px;font-family:Poppins,system-ui,Arial,sans-serif;color:#3a2330';

    var judul = document.createElement('strong');
    judul.textContent = 'Tulis komentar dulu';
    judul.style.fontSize = '16px';
    var info = document.createElement('div');
    info.textContent = 'Komentar wajib diisi sebelum kirim template ke Telegram.';
    info.style.cssText = 'font-size:13px;color:#6b5a66';

    var nama = document.createElement('input');
    nama.type = 'text';
    nama.maxLength = 30;
    nama.placeholder = 'Nama kamu (wajib diisi)';
    nama.style.cssText = 'width:100%;box-sizing:border-box;font:inherit;font-size:14px;padding:9px 11px;border:1px solid #efcfdc;border-radius:10px;background:#fffafc';

    var rating = document.createElement('div');
    rating.style.cssText = 'display:flex;gap:6px;font-size:26px;cursor:pointer';
    function gambarBintang() {
      rating.innerHTML = '';
      for (var i = 1; i <= 5; i++) {
        (function (n) {
          var s = document.createElement('span');
          s.textContent = '★';
          s.style.color = n <= bintang ? '#F5B301' : '#C9B8C0';
          s.onclick = function () { bintang = n; gambarBintang(); };
          rating.appendChild(s);
        })(i);
      }
    }
    gambarBintang();

    var teks = document.createElement('textarea');
    teks.rows = 3;
    teks.maxLength = 200;
    teks.placeholder = 'Tulis komentarmu...';
    teks.style.cssText = 'width:100%;box-sizing:border-box;font:inherit;font-size:14px;padding:9px 11px;border:1px solid #efcfdc;border-radius:10px;background:#fffafc;resize:vertical';

    var err = document.createElement('div');
    err.style.cssText = 'font-size:13px;color:#B84B72;min-height:1.2em';

    var aksi = document.createElement('div');
    aksi.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end';
    var batal = document.createElement('button');
    batal.type = 'button';
    batal.textContent = 'Batal';
    batal.setAttribute('style', KEDUA);
    batal.onclick = function () { lapis.remove(); };
    var kirim = document.createElement('button');
    kirim.type = 'button';
    kirim.textContent = 'Kirim komentar';
    kirim.setAttribute('style', UTAMA);
    kirim.onclick = function () {
      var n = nama.value.trim();
      var t = teks.value.trim();
      if (!n) { err.textContent = 'Nama wajib diisi.'; return; }
      if (!t) { err.textContent = 'Komentar wajib diisi.'; return; }
      parent.postMessage({ comment: { n: n, s: bintang, t: t } }, '*');
      tandaiKomen();
      lapis.remove();
      perbaruiTelegram();
    };
    aksi.appendChild(batal);
    aksi.appendChild(kirim);

    kartu.appendChild(judul);
    kartu.appendChild(info);
    kartu.appendChild(nama);
    kartu.appendChild(rating);
    kartu.appendChild(teks);
    kartu.appendChild(err);
    kartu.appendChild(aksi);
    lapis.appendChild(kartu);
    lapis.addEventListener('click', function (e) { if (e.target === lapis) lapis.remove(); });
    document.body.appendChild(lapis);
    nama.focus();
  }

  // ---------- Brief pesanan: link foto, lalu wording dari langkah 3 per poin ----------
  var sudahKirimBrief = null;
  function etiket(el) {
    var lb = el.closest('label');
    if (lb) {
      var teksLabel = Array.prototype.filter.call(lb.childNodes, function (n) {
        return n.nodeType === 3 || n.tagName === 'SPAN';
      }).map(function (n) { return n.textContent; }).join('').trim();
      if (teksLabel) return teksLabel;
    }
    // Kalau tidak ada label, pakai teks terdekat di atas isian (saudara sebelumnya, naik tingkat demi tingkat).
    var nod = el;
    while (nod && nod !== document.body) {
      var sebelum = nod.previousElementSibling;
      while (sebelum) {
        var t = (sebelum.textContent || '').replace(/\s+/g, ' ').trim();
        if (t && t.length < 90) return t;
        sebelum = sebelum.previousElementSibling;
      }
      nod = nod.parentElement;
    }
    return el.placeholder || el.id || 'Isian';
  }

  function bersihNilai(v) {
    return String(v || '').replace(/\s*\n\s*/g, ' / ').trim();
  }

  function buatBrief() {
    // Link foto (Google Drive) ditaruh paling atas, karena ini bagian draf yang penting.
    var fotoEl = document.querySelector('input[placeholder*="drive.google.com"]');
    var linkFoto = fotoEl ? bersihNilai(fotoEl.value) : '';

    var mode = document.querySelector('input[name="wording_mode"]:checked');
    var pakaiPembeli = !!(mode && mode.value === 'buyer');

    // Wording dari langkah 3: kotak per poin (awal dari demo dan nilai yang diubah pembeli).
    var semua = [];
    document.querySelectorAll('#buyer-wording-box [data-wi]').forEach(function (el, i) {
      var awal = bersihNilai(el.defaultValue);
      var baru = bersihNilai(el.value);
      semua.push({ no: i + 1, label: etiket(el), awal: awal, baru: baru, berubah: baru !== awal });
    });
    var adaUbahan = semua.some(function (w) { return w.berubah; });
    var dariPembeli = pakaiPembeli || adaUbahan;

    // Isian lain di langkah 3 (paket atau topik wording), selain kotak wording.
    var format = [];
    var stepWording = document.getElementById('step-3');
    if (stepWording) {
      Array.prototype.forEach.call(stepWording.querySelectorAll('input, textarea, select'), function (el) {
        if (el.closest('#buyer-wording-box') || el.closest('#cmt-list')) return;
        if (el.type === 'hidden' || el.type === 'button' || el.type === 'submit' || el.type === 'radio' || el.id === 'confirm-text') return;
        var nilai = bersihNilai(el.value);
        format.push('- ' + etiket(el) + ': ' + (nilai || '-'));
      });
    }

    var komen = Array.prototype.map.call(document.querySelectorAll('#cmt-list textarea, #cmt-list input'), function (t) {
      return bersihNilai(t.value);
    }).filter(Boolean);

    var baris = [];
    baris.push('BRIEF PESANAN ' + (dataStruk ? dataStruk.kode : '-'));
    baris.push('');
    baris.push('LINK FOTO');
    baris.push('- Link foto (Google Drive): ' + (linkFoto || '(belum diisi)'));
    baris.push('');
    baris.push('WORDING (dari langkah 3)');
    if (!dariPembeli) {
      baris.push('- Memakai wording dari demo (seller)');
    } else {
      baris.push('- Sumber: wording dari pembeli');
      semua.forEach(function (w) {
        if (w.berubah) {
          baris.push('- Wording ' + w.no + ' (' + w.label + '): dari pembeli');
          baris.push('  - Awal (demo): ' + (w.awal || '-'));
          baris.push('  - Diubah: ' + w.baru);
        } else {
          baris.push('- Wording ' + w.no + ' (' + w.label + '): dari demo (tidak diubah)');
        }
      });
    }
    if (format.length) {
      baris.push('');
      baris.push('PILIHAN WORDING (dari langkah 3)');
      baris.push.apply(baris, format);
    }
    baris.push('');
    baris.push('KOMENTAR TAMBAHAN (dari pembeli)');
    if (!komen.length) baris.push('- (tidak ada)');
    komen.forEach(function (k, i) { baris.push('- Komentar ' + (i + 1) + ': ' + k); });
    return baris.join('\n');
  }

  // Dikirim ke shell sebelum tombol asli berjalan, supaya brief ikut tersimpan bersama pesanan.
  function kirimBrief() {
    if (!dataStruk || sudahKirimBrief === dataStruk.kode) return;
    sudahKirimBrief = dataStruk.kode;
    var tgl = new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
    parent.postMessage({
      order: { id: dataStruk.kode, name: dataStruk.produk || 'Pesanan', emoji: '', total: dataStruk.total, date: tgl, brief: buatBrief() }
    }, '*');
  }

  // Tombol Buka Telegram: sebelum komentar terkirim, hanya membuka form komentar.
  // Sesudah komentar terkirim: template disalin, pesanan disimpan, lalu Telegram dibuka.
  link.addEventListener('click', function (e) {
    if (!sudahKomen()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      bukaKomen();
      return;
    }
    // Sudah ada komentar: template disalin, Telegram dibuka, lalu tombol asli tetap berjalan
    // supaya pesanan tersimpan dan muncul di admin.
    kirimBrief();
    salin();
    window.open('https://t.me/aliaworki', '_blank');
  }, true);

  var teks = null;
  var tombolSalin = null;
  var tombolLihat = null;
  var tombolUnduh = null;
  var lama = link.nextElementSibling;
  if (lama && lama.tagName === 'P') lama.remove();

  var box = document.createElement('div');
  box.style.cssText = 'display:flex;flex-direction:column;gap:12px;width:100%;box-sizing:border-box';
  box.innerHTML =
    '<div style="background:#fff;border:1px solid #efcfdc;border-radius:16px;padding:12px;display:flex;flex-direction:column;gap:10px;box-sizing:border-box">' +
      '<span id="bls-komen-info" style="font:13px/1.5 Poppins,system-ui,Arial,sans-serif;color:#6b5a66">Isi komentar dulu, baru kamu bisa kirim template ke Telegram.</span>' +
      '<button id="bls-isi-komen" type="button" style="' + UTAMA + ';width:100%">Isi komentar dulu</button>' +
      '<span style="font:600 14px Poppins,system-ui,Arial,sans-serif;color:#3a2330">Template konfirmasi</span>' +
      '<textarea id="confirm-text" readonly rows="6" placeholder="Template muncul di sini" style="width:100%;box-sizing:border-box;font:13px/1.5 ui-monospace,Consolas,monospace;padding:10px;border:1px solid #efcfdc;border-radius:12px;background:#fffafc;resize:vertical"></textarea>' +
      '<div style="display:flex;flex-wrap:wrap;gap:8px">' +
        '<button id="copy-msg" type="button" style="' + KEDUA + '">Salin template</button>' +
        '<button id="lihat-struk" type="button" style="' + KEDUA + '">Lihat Struk</button>' +
        '<button id="unduh-struk" type="button" style="' + UTAMA + '">Download Struk</button>' +
      '</div>' +
    '</div>' +
    '<ol style="font:13px/1.6 Poppins,system-ui,Arial,sans-serif;color:#6b5a66;padding-left:20px;margin:0">' +
      '<li>Isi komentar dulu.</li>' +
      '<li>Tekan Buka Telegram di atas. Template otomatis disalin.</li>' +
      '<li>Tempel (Ctrl+V) di chat Telegram dan kirim.</li>' +
      '<li>Lampirkan bukti pembayaran di chat yang sama.</li>' +
    '</ol>';
  link.insertAdjacentElement('afterend', box);
  infoKomen = document.getElementById('bls-komen-info');
  tombolIsi = document.getElementById('bls-isi-komen');
  tombolIsi.addEventListener('click', function () { bukaKomen(); });

  teks = document.getElementById('confirm-text');
  tombolSalin = document.getElementById('copy-msg');
  tombolLihat = document.getElementById('lihat-struk');
  tombolUnduh = document.getElementById('unduh-struk');

  // Template diambil dari tautan cadangan yang sudah disusun halaman pesanan saat
  // langkah pembayaran tampil (isinya sama dengan pesan konfirmasi).
  function buatTemplate() {
    var fb = document.getElementById('fallback-link');
    var h = fb ? (fb.getAttribute('href') || '') : '';
    var i = h.indexOf('?text=');
    if (i < 0) return '';
    try {
      return decodeURIComponent(h.slice(i + 6)).replace(/\nRiwayat[^\n]*/, '');
    } catch (e) { return ''; }
  }

  // Rincian dan total dari template, untuk struk.
  function parseStruk(pesan) {
    var m = pesan.match(/Kode Pesanan : (NT-\d+)/);
    if (!m) return null;
    var baris = pesan.split('\n');
    var produk = '', total = '', rincian = [], mulai = -1, selesai = -1;
    baris.forEach(function (b, i) {
      if (/^Produk\s*:/.test(b)) produk = b.replace(/^Produk\s*:\s*/, '').trim();
      if (/^Rincian\s*:/.test(b) && mulai < 0) mulai = i;
      if (/^Total\s*:/.test(b) && selesai < 0) {
        selesai = i;
        total = b.replace(/^Total\s*:\s*/, '').trim();
      }
    });
    if (mulai >= 0 && selesai > mulai) {
      for (var i = mulai; i < selesai; i++) {
        var t = baris[i].replace(/^Rincian\s*:\s*/, '').trim();
        if (t) rincian.push(t);
      }
    }
    return { kode: m[1], produk: produk, rincian: rincian, total: total };
  }

  function teksStruk(d) {
    var s = 'STRUK PEMBAYARAN - NINI THINGS\n';
    s += '------------------------------\n';
    s += 'Produk  : ' + (d.produk || '-') + '\n';
    s += 'Rincian :\n';
    (d.rincian || []).forEach(function (r) { s += '  - ' + r + '\n'; });
    s += '\nTOTAL   : ' + (d.total || '-') + '\n';
    s += '------------------------------\n';
    return s;
  }

  function autosize() {
    teks.style.height = 'auto';
    teks.style.height = teks.scrollHeight + 'px';
  }
  new ResizeObserver(autosize).observe(teks);

  // Dicek tiap 150 ms, jadi template langsung muncul begitu langkah pembayaran tampil.
  function segarkan() {
    var pesan = buatTemplate();
    if (pesan && pesan !== teks.value) {
      teks.value = pesan;
      autosize();
    }
    var d = parseStruk(teks.value);
    if (d) {
      dataStruk = d;
      try { localStorage.setItem('bls_struk_' + d.kode, JSON.stringify(d)); } catch (e) {}
    }
    tombolLihat.disabled = !dataStruk;
    tombolUnduh.disabled = !dataStruk;
    tombolLihat.style.opacity = dataStruk ? '1' : '.5';
    tombolUnduh.style.opacity = dataStruk ? '1' : '.5';
    perbaruiTelegram();
  }
  segarkan();
  setInterval(segarkan, 150);

  // Salin template.
  function berhasil() {
    tombolSalin.textContent = 'Tersalin ✓';
    setTimeout(function () { tombolSalin.textContent = 'Salin template'; }, 2000);
  }
  function salinCadangan() {
    teks.removeAttribute('readonly');
    teks.focus();
    teks.select();
    try { if (document.execCommand('copy')) berhasil(); } catch (e) {}
    teks.setAttribute('readonly', '');
  }
  function salin() {
    segarkan();
    var m = teks.value;
    if (!m) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(m).then(berhasil, salinCadangan);
    } else {
      salinCadangan();
    }
  }
  tombolSalin.addEventListener('click', salin);

  // Lihat struk (pop-up, lebar menyesuaikan layar).
  function tampilModal() {
    if (!dataStruk) return;
    var lapis = document.createElement('div');
    lapis.style.cssText = 'position:fixed;inset:0;background:rgba(58,35,48,.45);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;z-index:200';
    var kartu = document.createElement('div');
    kartu.style.cssText = 'background:#fff;border-radius:18px;padding:18px;width:100%;max-width:420px;max-height:90vh;overflow:auto;box-sizing:border-box;display:flex;flex-direction:column;gap:12px;font-family:Poppins,system-ui,Arial,sans-serif;color:#3a2330';
    var judul = document.createElement('strong');
    judul.textContent = 'Struk ' + dataStruk.kode;
    judul.style.fontSize = '16px';
    var isi = document.createElement('pre');
    isi.textContent = teksStruk(dataStruk);
    isi.style.cssText = 'margin:0;white-space:pre-wrap;word-break:break-word;font:13px/1.5 ui-monospace,Consolas,monospace;background:#fffafc;border:1px solid #efcfdc;border-radius:12px;padding:12px';
    var aksi = document.createElement('div');
    aksi.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end';
    var unduh = document.createElement('button');
    unduh.type = 'button';
    unduh.textContent = 'Download Struk';
    unduh.setAttribute('style', UTAMA);
    unduh.onclick = unduhStruk;
    var tutup = document.createElement('button');
    tutup.type = 'button';
    tutup.textContent = 'Tutup';
    tutup.setAttribute('style', KEDUA);
    tutup.onclick = function () { lapis.remove(); };
    aksi.appendChild(tutup);
    aksi.appendChild(unduh);
    kartu.appendChild(judul);
    kartu.appendChild(isi);
    kartu.appendChild(aksi);
    lapis.appendChild(kartu);
    lapis.addEventListener('click', function (e) { if (e.target === lapis) lapis.remove(); });
    document.body.appendChild(lapis);
  }

  function unduhStruk() {
    if (!dataStruk) return;
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([teksStruk(dataStruk)], { type: 'text/plain;charset=utf-8' }));
    a.download = 'struk-' + dataStruk.kode + '.txt';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  tombolLihat.addEventListener('click', tampilModal);
  tombolUnduh.addEventListener('click', unduhStruk);
});