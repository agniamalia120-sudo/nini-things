// public/js/adminfix.js
// Halaman Kelola Produk (admin). Semua form (katalog, ubah, edit form, jenis, tipe, riwayat)
// tampil sebagai popup di halaman ini, jadi tidak perlu file halaman tambahan.
document.addEventListener('DOMContentLoaded', function () {
  var rows = document.getElementById('rows');
  var judul = document.getElementById('list-title');
  if (!rows) return;

  // 1. Buang tampilan HP: status bar "9:41" dan bingkai. Navbar bawah tetap dipakai.
  var jam = Array.prototype.find.call(document.querySelectorAll('span'), function (s) {
    return s.textContent.trim() === '9:41';
  });
  if (jam && jam.parentElement) jam.parentElement.remove();
  Array.prototype.forEach.call(document.querySelectorAll('.max-w-\\[390px\\]'), function (e) {
    e.style.maxWidth = '1100px';
    e.style.margin = '0 auto';
    e.style.boxShadow = 'none';
    e.style.border = '0';
    e.style.borderRadius = '0';
  });

  // 2. Daftar lama dari demo disembunyikan, diganti daftar bertingkat.
  rows.style.display = 'none';

  var UTAMA = 'border:0;border-radius:999px;padding:9px 14px;font:600 13px Poppins,system-ui,Arial,sans-serif;cursor:pointer;background:#B84B72;color:#fff';
  var KEDUA = 'border:1px solid #B84B72;border-radius:999px;padding:8px 13px;font:600 13px Poppins,system-ui,Arial,sans-serif;cursor:pointer;background:#fff;color:#B84B72';
  var KARTU = 'background:#fff;border:1px solid #efcfdc;border-radius:16px;padding:12px;display:flex;flex-direction:column;gap:6px';
  var INPUT = 'width:100%;box-sizing:border-box;font:inherit;font-size:14px;padding:9px 11px;border:1px solid #efcfdc;border-radius:10px;background:#fffafc';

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
  function rp(n) { return 'Rp' + Number(n || 0).toLocaleString('id-ID'); }
  function input(nilai, tipe) {
    var i = document.createElement('input');
    i.type = tipe || 'text';
    i.value = nilai === undefined || nilai === null ? '' : String(nilai);
    i.setAttribute('style', INPUT);
    return i;
  }
  function select(opsi, pilih) {
    var s = document.createElement('select');
    s.setAttribute('style', INPUT);
    opsi.forEach(function (o) {
      var op = document.createElement('option');
      op.value = o;
      op.textContent = o;
      s.appendChild(op);
    });
    if (pilih) s.value = pilih;
    return s;
  }
  function campo(label, isi) {
    var w = el('label', null, 'display:grid;gap:6px;font-size:13px;font-weight:600;color:#3a2330;flex:1;min-width:180px');
    w.appendChild(el('span', label));
    w.appendChild(isi);
    return w;
  }
  function kirim(metode, url, isi) {
    return fetch(url, { method: metode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(isi) })
      .then(function (r) {
        return r.json().then(function (j) { return { ok: r.ok, j: j }; }, function () { return { ok: r.ok, j: {} }; });
      });
  }

  // ---------- Popup ----------
  var lapis = null;
  function tutup() {
    if (lapis) { lapis.remove(); lapis = null; }
  }
  function popup(judulTeks, isiEl, tombolKanan) {
    tutup();
    lapis = el('div', null, 'position:fixed;inset:0;background:rgba(58,35,48,.45);display:flex;align-items:flex-start;justify-content:center;padding:16px;overflow:auto;z-index:100');
    var kotak = el('div', null, 'background:#fff;border-radius:20px;padding:18px;width:100%;max-width:600px;display:flex;flex-direction:column;gap:12px;box-shadow:0 12px 36px rgba(184,75,114,.25);margin:auto 0');
    var head = el('div', null, 'display:flex;justify-content:space-between;align-items:center;gap:8px');
    head.appendChild(el('strong', judulTeks, 'font-size:17px;color:#3a2330'));
    head.appendChild(tombol('Tutup', KEDUA, tutup));
    kotak.appendChild(head);
    kotak.appendChild(isiEl);
    var err = el('div', null, 'color:#B84B72;font-size:13px;min-height:1.2em');
    kotak.appendChild(err);
    var aksi = el('div', null, 'display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap');
    (tombolKanan || []).forEach(function (t) { aksi.appendChild(t); });
    kotak.appendChild(aksi);
    lapis.appendChild(kotak);
    lapis.addEventListener('click', function (e) { if (e.target === lapis) tutup(); });
    document.body.appendChild(lapis);
    return { err: err };
  }

  // ---------- Data ----------
  var DATA = { types: {}, produk: [], words: {} };
  function ambilData() {
    return Promise.all([
      fetch('/api/admin/types', { cache: 'no-store' }).then(function (r) { return r.json(); }),
      fetch('/api/products', { cache: 'no-store' }).then(function (r) { return r.json(); }),
      fetch('/api/settings', { cache: 'no-store' }).then(function (r) { return r.json(); })
    ]).then(function (h) {
      if (h[0].error) throw new Error(h[0].error);
      DATA.types = h[0];
      DATA.produk = Array.isArray(h[1]) ? h[1] : [];
      DATA.words = (h[2] && h[2].words) || {};
    });
  }

  // ---------- Form katalog baru / ubah ----------
  function bukaProduk(p) {
    var baru = !p;
    p = p || {};
    var foto = p.photo || '';
    var fotoBerubah = false;
    var pv = el('div', null, 'width:110px;height:110px;border-radius:16px;background:#FCE1EA;display:grid;place-items:center;font-size:40px;font-weight:700;color:#B84B72;overflow:hidden;flex-shrink:0');
    function tampilFoto() {
      pv.innerHTML = '';
      if (foto) {
        var img = document.createElement('img');
        img.src = foto;
        img.setAttribute('style', 'width:100%;height:100%;object-fit:cover');
        pv.appendChild(img);
      } else {
        pv.textContent = (p.name || '+').charAt(0).toUpperCase();
      }
    }
    tampilFoto();
    var berkas = document.createElement('input');
    berkas.type = 'file';
    berkas.accept = 'image/*';
    berkas.setAttribute('style', 'font-size:13px');
    berkas.onchange = function () {
      var f = berkas.files[0];
      if (!f) return;
      var im = new Image();
      im.onload = function () {
        var s = Math.min(1, 800 / Math.max(im.width, im.height));
        var c = document.createElement('canvas');
        c.width = Math.round(im.width * s);
        c.height = Math.round(im.height * s);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        foto = c.toDataURL('image/jpeg', 0.85);
        fotoBerubah = true;
        URL.revokeObjectURL(im.src);
        tampilFoto();
      };
      im.src = URL.createObjectURL(f);
      berkas.value = '';
    };
    var hapusFoto = tombol('Hapus foto', KEDUA, function () { foto = ''; fotoBerubah = true; tampilFoto(); });
    var fotoRow = el('div', null, 'display:flex;gap:12px;align-items:center;flex-wrap:wrap');
    var kolomFoto = el('div', null, 'display:grid;gap:8px');
    kolomFoto.appendChild(el('span', 'Foto katalog', 'font-size:13px;font-weight:600'));
    kolomFoto.appendChild(berkas);
    kolomFoto.appendChild(hapusFoto);
    fotoRow.appendChild(pv);
    fotoRow.appendChild(kolomFoto);

    var nama = input(p.name);
    var jenis = select(Object.keys(DATA.types), p.kind || Object.keys(DATA.types)[0]);
    var tipe = select([]);
    function isiTipe(pilih) {
      var daftar = DATA.types[jenis.value] || [];
      tipe.innerHTML = '';
      daftar.forEach(function (t) {
        var op = document.createElement('option');
        op.value = t;
        op.textContent = t;
        tipe.appendChild(op);
      });
      if (pilih && daftar.indexOf(pilih) >= 0) tipe.value = pilih;
    }
    isiTipe(p.tipe);
    jenis.onchange = function () { isiTipe(); };
    var harga = input(p.price, 'number');
    harga.min = '0';
    var link = input(p.url, 'url');
    link.placeholder = 'https://...';
    var desc = document.createElement('textarea');
    desc.rows = 3;
    desc.value = p.desc || '';
    desc.setAttribute('style', INPUT);

    var wrap = el('div', null, 'display:grid;gap:10px');
    wrap.appendChild(fotoRow);
    wrap.appendChild(campo('Nama', nama));
    var dua = el('div', null, 'display:flex;gap:10px;flex-wrap:wrap');
    dua.appendChild(campo('Jenis', jenis));
    dua.appendChild(campo('Tipe', tipe));
    wrap.appendChild(dua);
    wrap.appendChild(campo('Harga (Rp)', harga));
    wrap.appendChild(campo('Link demo', link));
    wrap.appendChild(campo('Deskripsi', desc));

    var pop;
    var simpan = tombol(baru ? 'Simpan Katalog' : 'Simpan Perubahan', UTAMA, function () {
      simpan.disabled = true;
      var isi = { name: nama.value, kind: jenis.value, tipe: tipe.value, price: harga.value, url: link.value, desc: desc.value };
      if (baru || fotoBerubah) isi.photo = foto;
      var url = baru ? '/api/admin/products' : '/api/admin/products/' + encodeURIComponent(p.id);
      kirim(baru ? 'POST' : 'PUT', url, isi).then(function (h) {
        if (!h.ok) throw new Error(h.j.error || 'kode error');
        tutup();
        load();
      }).catch(function (e) {
        pop.err.textContent = 'Gagal menyimpan: ' + e.message;
        simpan.disabled = false;
      });
    });
    pop = popup(baru ? 'Katalog Baru' : 'Ubah Katalog', wrap, [simpan]);
  }

  // ---------- Edit form (langkah demi langkah) ----------
  function bukaWords(p) {
    var W = (DATA.words[p.id] || p.words || []).map(function (w) {
      return [String(w[0] || ''), String(w[1] || ''), w[2] ? 1 : 0];
    });
    var box = el('div', null, 'display:grid;gap:10px');

    function pindah(i, arah) {
      var j = i + arah;
      if (j < 0 || j >= W.length) return;
      var t = W[i]; W[i] = W[j]; W[j] = t;
      gambar();
    }

    function gambar() {
      box.innerHTML = '';
      W.forEach(function (w, i) {
        var item = el('div', null, 'border:1px solid #efcfdc;border-radius:14px;padding:10px;display:grid;gap:6px;background:#fffafc');
        var atas = el('div', null, 'display:flex;gap:6px;align-items:center;flex-wrap:wrap');
        atas.appendChild(el('span', (i + 1) + '.', 'font-weight:700;color:#B84B72;min-width:26px'));
        var lab = input(w[0]);
        lab.placeholder = 'Nama pertanyaan';
        lab.setAttribute('style', INPUT + ';flex:1;min-width:160px');
        lab.oninput = function () { W[i][0] = lab.value; };
        var tp = select(['Teks', 'Paragraf'], w[2] ? 'Paragraf' : 'Teks');
        tp.setAttribute('style', INPUT + ';width:auto');
        tp.onchange = function () { W[i][2] = tp.value === 'Paragraf' ? 1 : 0; };
        atas.appendChild(lab);
        atas.appendChild(tp);
        item.appendChild(atas);
        var isi = document.createElement('textarea');
        isi.rows = 2;
        isi.value = w[1];
        isi.placeholder = 'Teks yang tampil';
        isi.setAttribute('style', INPUT);
        isi.oninput = function () { W[i][1] = isi.value; };
        item.appendChild(isi);
        var t2 = el('div', null, 'display:flex;gap:6px;flex-wrap:wrap');
        t2.appendChild(tombol('Naik', KEDUA, function () { pindah(i, -1); }));
        t2.appendChild(tombol('Turun', KEDUA, function () { pindah(i, 1); }));
        t2.appendChild(tombol('Hapus', KEDUA, function () { W.splice(i, 1); gambar(); }));
        item.appendChild(t2);
        box.appendChild(item);
      });
    }
    gambar();

    var wrap = el('div', null, 'display:grid;gap:10px');
    wrap.appendChild(box);
    wrap.appendChild(tombol('+ Tambah ke Form', KEDUA, function () {
      W.push(['Pertanyaan baru', '', 0]);
      gambar();
    }));

    var pop;
    var simpan = tombol('Simpan Form', UTAMA, function () {
      simpan.disabled = true;
      kirim('PUT', '/api/admin/words', { id: p.id, words: W }).then(function (h) {
        if (!h.ok) throw new Error(h.j.error || 'kode error');
        tutup();
        load();
      }).catch(function (e) {
        pop.err.textContent = 'Gagal menyimpan: ' + e.message;
        simpan.disabled = false;
      });
    });
    pop = popup('Edit Form: ' + p.name, wrap, [simpan]);
  }

  // ---------- Jenis dan tipe ----------
  function bukaJenis() {
    var nama = input('');
    nama.placeholder = 'Contoh: Video';
    var wrap = el('div', null, 'display:grid;gap:10px');
    wrap.appendChild(campo('Nama jenis', nama));
    var pop;
    var simpan = tombol('Simpan Jenis', UTAMA, function () {
      var v = nama.value.trim();
      if (!v) { pop.err.textContent = 'Nama jenis wajib diisi.'; return; }
      simpan.disabled = true;
      kirim('POST', '/api/admin/jenis', { name: v }).then(function (h) {
        if (!h.ok) throw new Error(h.j.error || 'kode error');
        tutup();
        load();
      }).catch(function (e) {
        pop.err.textContent = 'Gagal menyimpan: ' + e.message;
        simpan.disabled = false;
      });
    });
    pop = popup('Jenis Katalog Baru', wrap, [simpan]);
    nama.focus();
  }

  function bukaTipe(jenisAwal) {
    var jenis = select(Object.keys(DATA.types), jenisAwal);
    var nama = input('');
    nama.placeholder = 'Contoh: Anniversary';
    var wrap = el('div', null, 'display:grid;gap:10px');
    wrap.appendChild(campo('Jenis', jenis));
    wrap.appendChild(campo('Nama tipe', nama));
    var pop;
    var simpan = tombol('Simpan Tipe', UTAMA, function () {
      var v = nama.value.trim();
      if (!v) { pop.err.textContent = 'Nama tipe wajib diisi.'; return; }
      simpan.disabled = true;
      kirim('POST', '/api/admin/types', { kind: jenis.value, name: v }).then(function (h) {
        if (!h.ok) throw new Error(h.j.error || 'kode error');
        tutup();
        load();
      }).catch(function (e) {
        pop.err.textContent = 'Gagal menyimpan: ' + e.message;
        simpan.disabled = false;
      });
    });
    pop = popup('Tipe Katalog Baru', wrap, [simpan]);
    nama.focus();
  }

  // ---------- Riwayat pesanan: cari, konfirmasi bayar, dan hapus per kode pesanan ----------
  function bukaRiwayat() {
    var cari = input('');
    cari.placeholder = 'Cari kode pesanan, contoh: NT-2636';
    var daftar = el('div', null, 'display:grid;gap:8px');
    var wrap = el('div', null, 'display:grid;gap:10px');
    wrap.appendChild(campo('Cari', cari));
    wrap.appendChild(daftar);
    var pop = popup('Riwayat Pesanan', wrap, []);
    var semua = [];
    var status = {};
    var BELUM = ['', 'Menunggu pembayaran', 'Cek Bayar', 'Konfirmasi Bayar'];

    function gambar() {
      daftar.innerHTML = '';
      var q = cari.value.trim().toUpperCase();
      var hasil = semua.filter(function (o) {
        return !q || String(o.id).toUpperCase().indexOf(q) >= 0;
      });
      if (!hasil.length) daftar.appendChild(el('div', 'Tidak ada pesanan.', 'font-size:13px;color:#8a6b7a'));
      hasil.forEach(function (o) {
        var s = status[o.id] || '';
        var belumBayar = BELUM.indexOf(s) !== -1;
        var r = el('div', null, 'display:flex;align-items:center;gap:8px;flex-wrap:wrap;border:1px solid #efcfdc;border-radius:12px;padding:8px 10px');
        var info = el('div', null, 'flex:1;min-width:160px;display:flex;flex-direction:column');
        info.appendChild(el('span', String(o.id), 'font-weight:700;color:#B84B72;font-size:14px'));
        info.appendChild(el('span', (o.name || '-') + ' · ' + (o.total || '') + ' · ' + (s || 'Menunggu pembayaran'), 'font-size:12px;color:#8a6b7a'));
        r.appendChild(info);
        if (belumBayar) {
          r.appendChild(tombol('Konfirmasi Bayar', UTAMA, function () {
            kirim('PATCH', '/api/admin/orders/' + encodeURIComponent(o.id) + '/status', { status: 'Sedang Dikerjakan' }).then(function (h) {
              if (!h.ok) throw new Error(h.j.error || 'kode error');
              status[o.id] = 'Sedang Dikerjakan';
              gambar();
            }).catch(function (e) {
              pop.err.textContent = 'Gagal konfirmasi: ' + e.message;
            });
          }));
        }
        var b = tombol('Hapus', KEDUA, null);
        b.onclick = function () {
          if (b.dataset.yakin !== '1') {
            b.dataset.yakin = '1';
            b.textContent = 'Yakin hapus?';
            b.setAttribute('style', UTAMA);
            return;
          }
          b.disabled = true;
          fetch('/api/admin/orders/' + encodeURIComponent(o.id), { method: 'DELETE' }).then(function (r2) {
            if (!r2.ok) throw new Error('kode ' + r2.status);
            semua = semua.filter(function (x) { return x.id !== o.id; });
            gambar();
          }).catch(function (e) {
            pop.err.textContent = 'Gagal menghapus: ' + e.message;
            b.disabled = false;
          });
        };
        r.appendChild(b);
        daftar.appendChild(r);
      });
    }

    cari.oninput = gambar;
    fetch('/api/admin/orders', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) {
      semua = Array.isArray(d.orders) ? d.orders : [];
      status = d.st || {};
      gambar();
    }).catch(function (e) {
      pop.err.textContent = 'Gagal memuat riwayat: ' + e.message;
    });
  }

  // ---------- Daftar bertingkat ----------
  var panel = el('div', null, 'display:flex;flex-direction:column;gap:14px;margin:12px 0');
  var bar = el('div', null, 'display:flex;flex-wrap:wrap;gap:8px');
  var isiGrup = el('div', null, 'display:flex;flex-direction:column;gap:14px');
  panel.appendChild(bar);
  panel.appendChild(isiGrup);
  rows.parentNode.insertBefore(panel, rows);

  function baris(p) {
    var r = el('div', null, 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:6px 0;border-top:1px solid #f3e3ea');
    var foto = el('div', null, 'width:44px;height:44px;border-radius:12px;background:#FCE1EA;display:grid;place-items:center;font-weight:700;color:#B84B72;overflow:hidden;flex-shrink:0');
    if (p.photo) {
      var img = document.createElement('img');
      img.src = p.photo;
      img.setAttribute('style', 'width:100%;height:100%;object-fit:cover');
      foto.appendChild(img);
    } else {
      foto.textContent = (p.name || '?').charAt(0).toUpperCase();
    }
    var info = el('div', null, 'flex:1;min-width:140px;display:flex;flex-direction:column');
    info.appendChild(el('span', p.name, 'font-weight:600;font-size:14px'));
    info.appendChild(el('span', rp(p.price), 'font-size:12px;color:#8a6b7a'));
    r.appendChild(foto);
    r.appendChild(info);
    r.appendChild(tombol('Edit form', KEDUA, function () { bukaWords(p); }));
    r.appendChild(tombol('Ubah', KEDUA, function () { bukaProduk(p); }));
    return r;
  }

  function render() {
    isiGrup.innerHTML = '';
    var produk = DATA.produk;
    if (judul) {
      judul.style.display = '';
      judul.textContent = 'Daftar Katalog (' + produk.length + ')';
    }
    var per = {};
    produk.forEach(function (p) {
      var kunci = (p.kind || 'Web') + '|' + (p.tipe || p.cat || '');
      (per[kunci] = per[kunci] || []).push(p);
    });
    var dipakai = {};
    Object.keys(DATA.types).forEach(function (jenis) {
      var blok = el('div', null, KARTU);
      var head = el('div', null, 'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap');
      head.appendChild(el('strong', jenis, 'font-size:15px'));
      head.appendChild(tombol('+ Tipe ' + jenis, KEDUA, function () { bukaTipe(jenis); }));
      blok.appendChild(head);
      (DATA.types[jenis] || []).forEach(function (tipe) {
        var kunci = jenis + '|' + tipe;
        var daftar = per[kunci] || [];
        dipakai[kunci] = true;
        blok.appendChild(el('div', tipe + ' (' + daftar.length + ')', 'font-size:13px;font-weight:600;color:#6b3450;margin-top:6px'));
        if (!daftar.length) blok.appendChild(el('div', 'Belum ada katalog.', 'font-size:12px;color:#8a6b7a'));
        daftar.forEach(function (p) { blok.appendChild(baris(p)); });
      });
      isiGrup.appendChild(blok);
    });
    var sisa = produk.filter(function (p) {
      return !dipakai[(p.kind || 'Web') + '|' + (p.tipe || p.cat || '')];
    });
    if (sisa.length) {
      var lain = el('div', null, KARTU);
      lain.appendChild(el('strong', 'Lainnya'));
      sisa.forEach(function (p) { lain.appendChild(baris(p)); });
      isiGrup.appendChild(lain);
    }
  }

  function load() {
    ambilData().then(function () {
      render();
    }).catch(function (e) {
      isiGrup.innerHTML = '';
      isiGrup.appendChild(el('div', 'Daftar katalog gagal dimuat: ' + e.message, 'color:#B84B72;font-size:14px'));
    });
  }

  bar.appendChild(tombol('+ Katalog baru', UTAMA, function () { bukaProduk(null); }));
  bar.appendChild(tombol('+ Jenis baru', KEDUA, function () { bukaJenis(); }));
  bar.appendChild(tombol('Riwayat Pesanan', KEDUA, function () { bukaRiwayat(); }));
  load();
});