/* =====================================================================
   SI-PANTAU ANGGARAN — rup.js (v1.7.0)
   Rencana Umum Pengadaan (format isian SIRUP): RUP Penyedia & RUP Swakelola,
   verifikasi tiga tingkat (Staf → Kasi → Kabid), paket dibuat dari RUP terverifikasi,
   impor laporan RUP (Excel/CSV), serta Laporan RUP: daftar & detail per paket (PDF/Excel).
   Aturan pagu & gerbang dijaga server (Rup.gs); di sini hanya pratinjau dan pemandu.
   ===================================================================== */
'use strict';
const RUP = {
  /** Pengaturan WAJIB_RUP (bawaan server v1.7.0 = YA). Server lama (tanpa kunci ini) → aturan RUP tidak dipaksakan di layar. */
  wajib() { const v = S.settings && S.settings.WAJIB_RUP; return v != null && v !== '' && String(v).toUpperCase() !== 'TIDAK'; },
  list() { return S.t.rup || []; },
  paket(id) { return id ? S.t.pengadaan.find((p) => p.ID_RUP === id) || null : null; },
  snap(r) { try { const x = JSON.parse((r && r.Data_Terverifikasi) || 'null'); return x && typeof x === 'object' ? x : null; } catch (e) { return null; } },
  bisaUbah(r) { return Can.editKontrak(Store.get('subkeg', r.ID_SubKeg)); },
  swa(r) { return String((r && r.Jenis_RUP) || '').toUpperCase() === 'SWAKELOLA'; },
  BLN: ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'],
  bulan(v) { const m = String(v || '').match(/^(\d{4})-(\d{2})/); return m ? RUP.BLN[Number(m[2]) - 1] + ' ' + m[1] : (v || '-'); },
  rentang(a, b) { if (!a && !b) return '-'; if (a && b && a === b) return RUP.bulan(a); return RUP.bulan(a) + ' s.d. ' + RUP.bulan(b); },
  yt(v) { return v === 'YA' ? 'Ya' : v === 'TIDAK' ? 'Tidak' : '-'; },
  jenisPengadaan(r) { return PK.JENIS[r.Jenis_Pengadaan] || r.Jenis_Pengadaan || '-'; },
  /** Metode paket menurut RUP (sama dengan paketDariRup_ di server) */
  metodePaket(r) { if (RUP.swa(r)) return 'Swakelola'; return ({ 'E-Purchasing': 'E-Purchasing / E-Katalog', Dikecualikan: 'Lainnya' })[r.Metode_Pemilihan] || r.Metode_Pemilihan || ''; },
  kePaket(r) { return { ID_RUP: r.ID_RUP, ID_SubKeg: r.ID_SubKeg, Kode_Rekening: r.Kode_Rekening, Nama_Paket: r.Nama_Paket, Pagu_Paket: num(r.Pagu), Kode_RUP: r.Kode_RUP || '', Jenis_RUP: r.Jenis_RUP || 'PENYEDIA', Jenis_Pengadaan: RUP.swa(r) ? '' : r.Jenis_Pengadaan, Metode: RUP.metodePaket(r), Lokasi: [r.Lokasi_Detail, r.Lokasi_Kota].filter(Boolean).join(', ') }; },
  /** RUP terverifikasi yang belum menjadi paket (untuk Tambah Paket) */
  siapPaket(idSk) { return RUP.list().filter((r) => (!idSk || r.ID_SubKeg === idSk) && Calc.verif(r) && RUP.snap(r) && !RUP.paket(r.ID_RUP) && Can.editKontrak(Store.get('subkeg', r.ID_SubKeg))); },
  /** Pagu acuan rekening: rincian versi aktif (paguRek); RKA Final yang menunggu DPA Perubahan diperiksa server */
  acuan(idSk, kode, kecuali) {
    const sk = Store.get('subkeg', idSk); if (!sk) return null;
    const rka = S.t.versiAnggaran.filter((v) => v.ID_SubKeg === idSk && v.Status === 'RKA').sort((a, b) => String(b.Tgl_Penetapan || b.Tgl_Impor).localeCompare(String(a.Tgl_Penetapan || a.Tgl_Impor)))[0];
    const rek = Calc.rekPagu(idSk), r = kode ? rek.find((x) => x.Kode_Rekening === kode) : null, rup = RUP.list().filter((x) => x.ID_SubKeg === idSk && x.ID_RUP !== kecuali);
    const lain = rup.filter((x) => x.Kode_Rekening === kode).reduce((a, x) => a + num(x.Pagu), 0), lainSk = rup.reduce((a, x) => a + num(x.Pagu), 0);
    const label = rka ? 'RKA Final' + (rka.Tgl_Penetapan ? ' ' + tgl(rka.Tgl_Penetapan) : '') : sk.Jenis_Versi ? (K.VERSI[sk.Jenis_Versi] || sk.Jenis_Versi) + ' aktif' : 'pagu Sub Kegiatan';
    if (rka) return { label, rka: true, lain, lainSk, ada: true };
    if (rek.length) return { label, pagu: r ? num(r.Pagu) : 0, uraian: r ? r.Uraian : '', ada: !!r, lain, lainSk, perRek: true };
    return { label, pagu: num(sk.Pagu), ada: true, lain: lainSk, lainSk, perRek: false };
  },
  acuanHtml(idSk, kode, pagu, kecuali) {
    if (!idSk) return '';
    const a = RUP.acuan(idSk, kode, kecuali); if (!a) return '';
    if (a.rka) return `<div class="note info" style="margin:0" data-acuan>${ic('info', 'sm')}<div>Acuan pagu: <b>${esc(a.label)}</b> (diimpor menjelang perubahan DPA). Batas per rekening diperiksa saat simpan. RUP lain di rekening ini ${rp(a.lain)}.</div></div>`;
    if (a.perRek && kode && !a.ada) return `<div class="note err" style="margin:0" data-acuan>${ic('warn', 'sm')}<div>Kode rekening <span class="mono">${esc(kode)}</span> tidak ada di rincian ${esc(a.label)} Sub Kegiatan ini. RUP akan ditolak saat disimpan.</div></div>`;
    if (a.perRek && !kode) return `<div class="hint" style="margin:0" data-acuan>Pilih kode rekening untuk melihat sisa pagu ${esc(a.label)}.</div>`;
    const sisa = a.pagu - a.lain - num(pagu), lebih = sisa < -0.5;
    return `<div class="note ${lebih ? 'err' : 'ok'}" style="margin:0" data-acuan>${ic(lebih ? 'warn' : 'check', 'sm')}<div>${a.perRek ? 'Pagu rekening' : 'Pagu Sub Kegiatan'} menurut ${esc(a.label)}: <b>${rp(a.pagu)}</b>${a.uraian ? ' · ' + esc(DpaPilih.pot(a.uraian, 60)) : ''} · RUP lain ${rp(a.lain)} · RUP ini ${rp(num(pagu))} → sisa <b>${rp(sisa)}</b>${lebih ? '. <b>Melebihi pagu — akan ditolak.</b>' : '.'}</div></div>`;
  },
  /** Alasan paket belum boleh berkontrak/SP2D ('' = boleh). Cermin gerbangPaket_ + gerbangDpa_ di server. */
  gerbang(p, aksi) {
    if (!RUP.wajib() || !p) return '';
    aksi = aksi || 'kontrak dan SP2D';
    if (!p.ID_RUP) return `Paket belum terhubung ke RUP. Tautkan ke RUP terverifikasi (Ubah paket) sebelum ${aksi}.`;
    if (p.Tunggu_RUP === 'YA') return `Paket dibekukan: RUP-nya sedang diubah dan menunggu verifikasi. ${aksi.charAt(0).toUpperCase() + aksi.slice(1)} ditahan.`;
    if (!Calc.verif(p)) return `Paket berstatus ${(K.ST_VERIF[Verif.st(p)] || [Verif.st(p)])[0]}. ${aksi.charAt(0).toUpperCase() + aksi.slice(1)} ditahan sampai paket diverifikasi PIC (Kabid).`;
    const sk = Store.get('subkeg', p.ID_SubKeg);
    if (sk && sk.Jenis_Versi === 'RKA_FINAL') return `Sub Kegiatan ${sk.Kode_SubKeg} baru memiliki RKA Final. ${aksi.charAt(0).toUpperCase() + aksi.slice(1)} menunggu DPA ditetapkan dan diimpor.`;
    return '';
  },
  sp2dPaket(id, kecuali) { return S.t.sp2d.filter((s) => s.ID_Paket === id && s.Status !== 'DITOLAK' && s.ID_SP2D !== kecuali).reduce((a, s) => a + num(s.Nilai_Total), 0); },
  /** Perbedaan inti terhadap cuplikan terakhir yang diverifikasi */
  beda(r) {
    const s = RUP.snap(r); if (!s) return [];
    const L = { ID_SubKeg: 'Sub Kegiatan', Kode_Rekening: 'Kode rekening', Nama_Paket: 'Nama paket', Pagu: 'Pagu', Kode_RUP: 'Kode RUP', Jenis_RUP: 'Jenis RUP', Jenis_Pengadaan: 'Jenis pengadaan', Metode_Pemilihan: 'Metode pemilihan' };
    const f = (k, v) => k === 'Pagu' ? rp(v) : k === 'ID_SubKeg' ? ((Store.get('subkeg', v) || {}).Kode_SubKeg || v) : k === 'Jenis_Pengadaan' ? (PK.JENIS[v] || v || '-') : k === 'Jenis_RUP' ? (K.JENIS_RUP[v] || v) : (v || '-');
    return Object.keys(L).filter((k) => k === 'Pagu' ? Math.abs(num(s[k]) - num(r[k])) > 0.5 : String(s[k] || '') !== String(r[k] || '')).map((k) => [L[k], f(k, s[k]), f(k, r[k])]);
  },
  stChips(r) {
    const jp = r.Jenis_Perubahan && Verif.st(r) !== 'TERVERIFIKASI' && r.Jenis_Perubahan !== 'BARU' ? stChip(K.JP_RUP, r.Jenis_Perubahan) : '';
    return (Verif.chip(r) || chip('Diverifikasi', 'ok')) + (jp ? '<span class="sub">' + jp + '</span>' : '');
  },

  /* ---------------- Laporan (cetak PDF & Excel) ---------------- */
  CSS: `@page{size:A4;margin:14mm 12mm}body{font:10pt/1.4 Arial,Helvetica,sans-serif;color:#111;margin:0}h1{font-size:13pt;margin:0 0 2px;text-align:center}h2{font-size:11pt;margin:14px 0 6px;border-bottom:1.5px solid #111;padding-bottom:2px}
    .kop{text-align:center;margin-bottom:10px}.kop p{margin:0;font-size:9.5pt}table{width:100%;border-collapse:collapse;margin:4px 0 8px}th,td{border:1px solid #555;padding:4px 6px;vertical-align:top;text-align:left}th{background:#e9edf3;font-size:9pt}
    td.n,th.n{text-align:right;white-space:nowrap}td.c,th.c{text-align:center}table.kv td:first-child{width:34%;background:#f6f7f9;font-weight:bold}.mono{font-family:Consolas,monospace;font-size:9pt}.mini{font-size:8.5pt;color:#444}
    .ft{margin-top:12px;font-size:8.5pt;color:#444}.pb{page-break-after:always}tr{page-break-inside:avoid}.land{}`,
  kop(judul, sub) {
    const s = S.settings;
    return `<div class="kop"><h1>${esc(judul)}</h1><p>${esc(sub || '')}</p><p>KLPD: ${esc(s.RUP_KLPD || 'Kota Balikpapan')} · Satuan Kerja: ${esc(s.RUP_SATKER || s.NAMA_INSTANSI || 'DINAS PERHUBUNGAN')} · Tahun Anggaran ${esc(S.tahun)}</p></div>`;
  },
  kaki() { return `<div class="ft">Dicetak dari ${esc(S.settings.NAMA_APLIKASI || 'SI-PANTAU ANGGARAN')} pada ${tglP(todayISO())} oleh ${esc((S.me && S.me.nama) || '-')}. Data RUP mengikuti isian SIRUP yang dicatat di aplikasi; status verifikasi di aplikasi dicantumkan (RUP yang belum Diverifikasi belum final).</div>`; },
  /** Detail satu RUP (format SIRUP) — dipakai di layar dan cetak */
  detailHtml(r, cetak) {
    const sk = Store.get('subkeg', r.ID_SubKeg) || {}, swa = RUP.swa(r);
    const kv = (rows) => `<table class="${cetak ? 'kv' : 't light kv-t'}"><tbody>${rows.filter(Boolean).map((x) => `<tr><td${cetak ? '' : ' style="width:34%"'}><b>${esc(x[0])}</b></td><td>${x[2] ? x[1] : esc(x[1] == null || x[1] === '' ? '-' : x[1])}</td></tr>`).join('')}</tbody></table>`;
    const tb = (head, rows) => `<table class="${cetak ? '' : 't light'}"><thead><tr>${head.map((h) => `<th${/Pagu|Rp/.test(h) ? ' class="n"' : ''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((x) => `<tr>${x.map((c, i) => `<td${/Pagu|Rp/.test(head[i]) ? ' class="n"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const h = (t) => cetak ? `<h2>${esc(t)}</h2>` : `<div class="lbl mt mb-s">${esc(t)}</div>`;
    const umum = [['Kode RUP', r.Kode_RUP || '(belum ada — isi dari SIRUP)'], ['Nama Paket', r.Nama_Paket], ['Nama KLPD', r.KLPD], ['Satuan Kerja', r.Satuan_Kerja], ['Tahun Anggaran', r.Tahun || S.tahun],
      ['Sub Kegiatan', skLabel(sk)], ['Kode Rekening', r.Kode_Rekening]];
    let out = h(swa ? 'Informasi Paket Swakelola' : 'Informasi Paket Penyedia') + kv(umum.concat(swa ? [
      ['Tipe Swakelola', K.TIPE_SWAKELOLA[r.Tipe_Swakelola] || r.Tipe_Swakelola], ['Penyelenggara Swakelola', r.Penyelenggara], ['Kegiatan', r.Kegiatan],
      ['Volume Pekerjaan', r.Volume], ['Uraian Pekerjaan', r.Uraian], ['Total Pagu', rp(r.Pagu)], ['Tanggal Umumkan Paket', r.Tgl_Umumkan ? tglP(r.Tgl_Umumkan) : '-']
    ] : [
      ['Volume Pekerjaan', r.Volume], ['Uraian Pekerjaan', r.Uraian], ['Spesifikasi Pekerjaan', r.Spesifikasi], ['Produk Dalam Negeri', RUP.yt(r.PDN)], ['Usaha Kecil/Koperasi', RUP.yt(r.Usaha_Kecil)],
      ['Pengadaan Berkelanjutan', `Aspek Ekonomi: ${RUP.yt(r.SPP_Ekonomi)} · Aspek Sosial: ${RUP.yt(r.SPP_Sosial)} · Aspek Lingkungan: ${RUP.yt(r.SPP_Lingkungan)}`],
      ['Pra DIPA / DPA', RUP.yt(r.Pra_DIPA)], ['Jenis Pengadaan', RUP.jenisPengadaan(r)], ['Total Pagu', rp(r.Pagu)], ['Metode Pemilihan', r.Metode_Pemilihan], ['Tanggal Umumkan Paket', r.Tgl_Umumkan ? tglP(r.Tgl_Umumkan) : '-']
    ]));
    out += h('Lokasi Pekerjaan') + tb(['No', 'Provinsi', 'Kabupaten/Kota', 'Detail Lokasi'], [[1, r.Lokasi_Provinsi || '-', r.Lokasi_Kota || '-', r.Lokasi_Detail || '-']]);
    out += h('Sumber Dana') + tb(['No', 'Sumber Dana', 'T.A.', 'KLPD', 'MAK', 'Pagu (Rp)'], [[1, r.Sumber_Dana || '-', r.Tahun || S.tahun, r.KLPD || '-', r.MAK || '-', fmtN(r.Pagu)]]);
    if (swa) out += h('Jadwal Pelaksanaan Pekerjaan') + tb(['Mulai', 'Akhir'], [[RUP.bulan(r.Pelaksanaan_Mulai), RUP.bulan(r.Pelaksanaan_Akhir)]]);
    else out += h('Pemanfaatan Barang/Jasa') + tb(['Mulai', 'Akhir'], [[RUP.bulan(r.Pemanfaatan_Mulai), RUP.bulan(r.Pemanfaatan_Akhir)]]) +
      h('Jadwal Pelaksanaan Kontrak') + tb(['Mulai', 'Akhir'], [[RUP.bulan(r.Kontrak_Mulai), RUP.bulan(r.Kontrak_Akhir)]]) +
      h('Jadwal Pemilihan Penyedia') + tb(['Mulai', 'Akhir'], [[RUP.bulan(r.Pemilihan_Mulai), RUP.bulan(r.Pemilihan_Akhir)]]);
    if (cetak) out += `<p class="mini">Status di aplikasi: ${esc((K.ST_VERIF[Verif.st(r)] || [Verif.st(r)])[0])}${r.Catatan ? ' · Catatan: ' + esc(r.Catatan) : ''}</p>`;
    return out;
  },
  /** Baris tabel daftar (format laporan RUP) */
  kolomDaftar(swa) {
    return swa ? [['No', ''], ['Kode RUP', ''], ['Nama Paket', ''], ['Pagu (Rp)', 'n'], ['Tipe Swakelola', ''], ['Penyelenggara', ''], ['Sumber Dana', ''], ['Waktu Pelaksanaan', ''], ['Status', '']]
      : [['No', ''], ['Kode RUP', ''], ['Nama Paket', ''], ['Pagu (Rp)', 'n'], ['Jenis Pengadaan', ''], ['Metode Pemilihan', ''], ['Sumber Dana', ''], ['Waktu Pemilihan', ''], ['Status', '']];
  },
  barisDaftar(r, i, swa) {
    const sk = Store.get('subkeg', r.ID_SubKeg) || {}, st = (K.ST_VERIF[Verif.st(r)] || [Verif.st(r)])[0];
    return swa ? [i + 1, r.Kode_RUP || '-', r.Nama_Paket, num(r.Pagu), 'Tipe ' + (r.Tipe_Swakelola || '-'), r.Penyelenggara || '-', r.Sumber_Dana || '-', RUP.rentang(r.Pelaksanaan_Mulai, r.Pelaksanaan_Akhir), st, sk.Kode_SubKeg, r.Kode_Rekening]
      : [i + 1, r.Kode_RUP || '-', r.Nama_Paket, num(r.Pagu), RUP.jenisPengadaan(r), r.Metode_Pemilihan || '-', r.Sumber_Dana || '-', RUP.rentang(r.Pemilihan_Mulai, r.Pemilihan_Akhir), st, sk.Kode_SubKeg, r.Kode_Rekening];
  },
  daftarHtml(rows, swa, ket) {
    const kol = RUP.kolomDaftar(swa), tot = rows.reduce((a, r) => a + num(r.Pagu), 0);
    return RUP.kop('RENCANA UMUM PENGADAAN — ' + (swa ? 'SWAKELOLA' : 'PENYEDIA'), ket) +
      `<table><thead><tr>${kol.map((k) => `<th class="${k[1]}">${esc(k[0])}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.map((r, i) => { const b = RUP.barisDaftar(r, i, swa);
        return `<tr><td class="c">${b[0]}</td><td class="mono">${esc(b[1])}</td><td>${esc(b[2])}<div class="mini">${esc(b[9] || '')} · Rek. ${esc(b[10] || '-')}</div></td><td class="n">${fmtN(b[3])}</td><td>${esc(b[4])}</td><td>${esc(b[5])}</td><td>${esc(b[6])}</td><td>${esc(b[7])}</td><td>${esc(b[8])}</td></tr>`; }).join('') : `<tr><td colspan="${kol.length}" class="c">Tidak ada RUP ${swa ? 'Swakelola' : 'Penyedia'}.</td></tr>`}</tbody>
      <tfoot><tr><th colspan="3">Jumlah ${rows.length} paket</th><th class="n">${fmtN(tot)}</th><th colspan="${kol.length - 4}"></th></tr></tfoot></table>`;
  },
  /** Cetak lewat iframe tersembunyi → dialog cetak browser (Simpan sebagai PDF) */
  cetak(judul, body, landscape) {
    const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${esc(judul)}</title><style>${RUP.CSS}${landscape ? '@page{size:A4 landscape}' : ''}</style></head><body>${body}${RUP.kaki()}</body></html>`;
    RUP._html = html;
    let fr = document.getElementById('rupCetak'); if (fr) fr.remove();
    fr = document.createElement('iframe'); fr.id = 'rupCetak'; fr.setAttribute('aria-hidden', 'true'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(fr);
    fr.onload = () => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { toast('Dialog cetak tidak dapat dibuka di peramban ini.', 'err'); } };
    fr.srcdoc = html;
    toast('Pilih "Simpan sebagai PDF" pada dialog cetak untuk mendapatkan berkas PDF.', 'info');
  },
  cetakDaftar(rows, swa, ket) { RUP.cetak('Laporan RUP ' + (swa ? 'Swakelola' : 'Penyedia') + ' ' + S.tahun, RUP.daftarHtml(rows, swa, ket), true); },
  cetakDetail(list) {
    RUP.cetak(list.length === 1 ? 'RUP ' + (list[0].Kode_RUP || list[0].Nama_Paket) : 'Detail RUP ' + S.tahun,
      list.map((r, i) => RUP.kop('DETAIL RENCANA UMUM PENGADAAN', (RUP.swa(r) ? 'Swakelola' : 'Penyedia') + (r.Kode_RUP ? ' · Kode RUP ' + r.Kode_RUP : '')) + RUP.detailHtml(r, true) + (i < list.length - 1 ? '<div class="pb"></div>' : '')).join(''));
  },
  /** Excel daftar: dua sheet (Penyedia, Swakelola) dengan kolom lengkap — judul kolom dapat diimpor ulang */
  KOL_XLS: ['Kode RUP', 'Nama Paket', 'Pagu', 'Jenis RUP', 'Jenis Pengadaan', 'Metode Pemilihan', 'Tipe Swakelola', 'Penyelenggara', 'Kegiatan', 'Sumber Dana', 'MAK', 'Kode Sub Kegiatan', 'Kode Rekening', 'KLPD', 'Satuan Kerja',
    'Provinsi', 'Kabupaten/Kota', 'Detail Lokasi', 'Volume Pekerjaan', 'Uraian Pekerjaan', 'Spesifikasi Pekerjaan', 'Produk Dalam Negeri', 'Usaha Kecil/Koperasi', 'Aspek Ekonomi', 'Aspek Sosial', 'Aspek Lingkungan', 'Pra DIPA/DPA',
    'Pemanfaatan Mulai', 'Pemanfaatan Akhir', 'Kontrak Mulai', 'Kontrak Akhir', 'Pemilihan Mulai', 'Pemilihan Akhir', 'Pelaksanaan Mulai', 'Pelaksanaan Akhir', 'Tanggal Umumkan', 'Status Verifikasi', 'Paket di Aplikasi'],
  barisXls(r) {
    const sk = Store.get('subkeg', r.ID_SubKeg) || {}, p = RUP.paket(r.ID_RUP);
    return [r.Kode_RUP, r.Nama_Paket, num(r.Pagu), K.JENIS_RUP[r.Jenis_RUP] || r.Jenis_RUP, RUP.swa(r) ? '' : RUP.jenisPengadaan(r), r.Metode_Pemilihan, r.Tipe_Swakelola, r.Penyelenggara, r.Kegiatan, r.Sumber_Dana, r.MAK, sk.Kode_SubKeg, r.Kode_Rekening, r.KLPD, r.Satuan_Kerja,
      r.Lokasi_Provinsi, r.Lokasi_Kota, r.Lokasi_Detail, r.Volume, r.Uraian, r.Spesifikasi, r.PDN, r.Usaha_Kecil, r.SPP_Ekonomi, r.SPP_Sosial, r.SPP_Lingkungan, r.Pra_DIPA,
      r.Pemanfaatan_Mulai, r.Pemanfaatan_Akhir, r.Kontrak_Mulai, r.Kontrak_Akhir, r.Pemilihan_Mulai, r.Pemilihan_Akhir, r.Pelaksanaan_Mulai, r.Pelaksanaan_Akhir, r.Tgl_Umumkan,
      (K.ST_VERIF[Verif.st(r)] || [Verif.st(r)])[0], p ? p.Nama_Paket : ''].map((v) => v == null ? '' : v);
  },
  xlsDaftar(rows, nama) {
    const lebar = RUP.KOL_XLS.map((k) => /Nama|Uraian|Spesifikasi|Penyelenggara|Kegiatan|Detail/.test(k) ? 40 : /MAK/.test(k) ? 36 : 16);
    const sheet = (swa) => { const rs = rows.filter((r) => RUP.swa(r) === swa); return { name: swa ? 'RUP Swakelola' : 'RUP Penyedia', cols: lebar, aoa: [RUP.KOL_XLS].concat(rs.map(RUP.barisXls), [[], ['Jumlah', rs.length + ' paket', rs.reduce((a, r) => a + num(r.Pagu), 0)]]) }; };
    exportXlsx(nama || 'Laporan_RUP_' + S.tahun, [sheet(false), sheet(true)]);
  },
  xlsDetail(r) {
    const aoa = [['DETAIL RENCANA UMUM PENGADAAN — ' + (RUP.swa(r) ? 'SWAKELOLA' : 'PENYEDIA')], []];
    RUP.KOL_XLS.forEach((k, i) => aoa.push([k, RUP.barisXls(r)[i]]));
    exportXlsx('RUP_' + (r.Kode_RUP || r.ID_RUP), [{ name: 'Detail RUP', cols: [28, 80], aoa }]);
  }
};

Pages.add({
  id: 'rup', title: 'Rencana Umum Pengadaan', icon: 'task', nav: true, group: 'Menu Utama', short: 'RUP', after: 'perencanaan',
  render(el, q, st) {
    if (q.id && Store.get('rup', q.id)) return this.detail(el, q, st);
    st.tab = q.tab || st.tab || 'PENYEDIA'; st.cari = st.cari || ''; st.bidang = st.bidang || ''; st.vs = st.vs || '';
    const al = Alur.get(); if (st.alurSk !== al.sk) { st.alurSk = al.sk; st.semua = false; }
    const skAlur = al.sk && !st.semua ? Store.get('subkeg', al.sk) : null;
    const all = RUP.list(), swa = st.tab === 'SWAKELOLA';
    const nPy = all.filter((r) => !RUP.swa(r)).length, nSw = all.length - nPy, pagu = all.reduce((a, r) => a + num(r.Pagu), 0);
    const nTunggu = all.filter((r) => Verif.tahap('rup', Verif.st(r))).length, nVer = all.filter((r) => Calc.verif(r)).length;
    const belumPaket = all.filter((r) => Calc.verif(r) && RUP.snap(r) && !RUP.paket(r.ID_RUP)).length;
    const skPagu = S.t.subkeg.reduce((a, s) => a + num(s.Pagu), 0);
    const bisaTambah = Can.role('ADMIN', 'PEJABAT', 'STAF');
    el.innerHTML = Alur.bar('rup') + ph({ eyebrow: 'Perencanaan Pengadaan · Format SIRUP', eyebrowIc: 'task', title: 'Rencana Umum Pengadaan (RUP)',
      desc: 'RUP Penyedia dan Swakelola per kode rekening sesuai RKA Final/DPA yang berlaku. Paket pengadaan dibuat dari RUP yang sudah diverifikasi; kontrak dan SP2D mengikuti paketnya.',
      acts: `<button class="btn" data-act="pdf">${ic('pdf', 'sm')}Laporan PDF</button><button class="btn" data-act="xls">${ic('excel', 'sm')}Laporan Excel</button>` + (bisaTambah ? `<button class="btn" data-act="imp">${ic('upload', 'sm')}Impor laporan RUP</button><button class="btn gold" data-act="add">${ic('add', 'sm')}Tambah RUP ${swa ? 'Swakelola' : 'Penyedia'}</button>` : '') }) +
      (RUP.wajib() ? '' : `<div class="note warn mb">${ic('warn', 'sm')}<div>Aturan RUP belum diwajibkan (Pengaturan → Umum → <b>Wajib RUP</b> = Tidak): paket, kontrak, dan SP2D masih dapat dibuat tanpa RUP.</div></div>`) +
      `<div class="grid g4 mb">${kpi({ l: 'Paket RUP', i: 'task', v: all.length + ' <small>paket</small>', s: nPy + ' Penyedia · ' + nSw + ' Swakelola' })}${kpi({ l: 'Total pagu RUP', i: 'bank', v: rpS(pagu), title: rp(pagu), bar: skPagu ? pagu / skPagu * 100 : 0, s: pct(skPagu ? pagu / skPagu * 100 : 0) + ' dari pagu Sub Kegiatan' })}
        ${kpi({ l: 'Verifikasi', i: 'verified', v: nVer + ' <small>/ ' + all.length + ' diverifikasi</small>', s: nTunggu ? chip(nTunggu + ' menunggu verifikasi', 'warn') : chip('tidak ada antrean', 'ok') })}${kpi({ l: 'Siap dibuat paket', i: 'gavel', gold: true, v: belumPaket + ' <small>RUP</small>', s: 'terverifikasi, belum menjadi paket' })}</div>
      <div class="card mb"><div class="tabs">${[['PENYEDIA', 'RUP Penyedia', nPy], ['SWAKELOLA', 'RUP Swakelola', nSw]].map((t) => `<button data-tab="${t[0]}" class="${st.tab === t[0] ? 'on' : ''}">${ic(t[0] === 'PENYEDIA' ? 'gavel' : 'group', 'sm')}${t[1]} <span class="chip slate">${t[2]}</span></button>`).join('')}</div>
        <div class="filters"><div class="search">${ic('search')}<input class="in" name="cari" placeholder="Cari kode RUP, nama paket, rekening, sub kegiatan…" value="${esc(st.cari)}"></div>${selectHtml('bidang', optBidang(), st.bidang)}${selectHtml('vs', [['', 'Semua status'], ['TERVERIFIKASI', 'Diverifikasi'], ['MENUNGGU', 'Menunggu verifikasi'], ['DRAF', 'Draf'], ['DITOLAK', 'Dikembalikan']], st.vs)}</div>
        ${al.sk ? `<div class="row" style="padding:0 14px 12px;gap:8px">${skAlur ? `${chip('Sub Kegiatan aktif: ' + skAlur.Kode_SubKeg, 'gold')}<span class="mini">${esc(DpaPilih.pot(skAlur.Nama_SubKegiatan, 70))}</span><button class="btn sm ghost" data-act="semua">Tampilkan semua RUP</button>` : `<button class="btn sm ghost" data-act="aktifSaja">Hanya Sub Kegiatan aktif</button>`}</div>` : ''}</div>
      <div class="card" id="tblRup"></div>`;
    const saring = () => {
      const c = norm(st.cari);
      return all.filter((r) => { const sk = Store.get('subkeg', r.ID_SubKeg) || {}, s = Verif.st(r);
        return RUP.swa(r) === swa && (!skAlur || r.ID_SubKeg === skAlur.ID_SubKeg) && (!st.bidang || sameBidang(sk.Bidang, st.bidang)) &&
          (!st.vs || (st.vs === 'MENUNGGU' ? !!Verif.tahap('rup', s) : st.vs === 'DITOLAK' ? (s === 'DITOLAK' || s === 'KEMBALI_KASI') : s === st.vs)) &&
          (!c || norm([r.Kode_RUP, r.Nama_Paket, r.Kode_Rekening, r.MAK, r.Penyelenggara, sk.Kode_SubKeg, sk.Nama_SubKegiatan].join(' ')).indexOf(c) > -1); })
        .sort((a, b) => String((Store.get('subkeg', a.ID_SubKeg) || {}).Kode_SubKeg || '').localeCompare(String((Store.get('subkeg', b.ID_SubKeg) || {}).Kode_SubKeg || ''), 'id', { numeric: true }) || String(a.Kode_Rekening).localeCompare(String(b.Kode_Rekening), 'id', { numeric: true }) || String(a.Nama_Paket).localeCompare(String(b.Nama_Paket)));
    };
    const ketSaring = () => [skAlur ? 'Sub Kegiatan ' + skAlur.Kode_SubKeg : '', st.bidang ? 'Bidang ' + st.bidang : '', st.vs ? 'status ' + ({ TERVERIFIKASI: 'Diverifikasi', MENUNGGU: 'menunggu verifikasi', DRAF: 'Draf', DITOLAK: 'Dikembalikan' })[st.vs] : '', st.cari ? 'pencarian "' + st.cari + '"' : ''].filter(Boolean).join(' · ');
    const draw = () => {
      const rows = saring(), box = $('#tblRup');
      if (!rows.length) { box.innerHTML = emptyBox(all.length ? 'Tidak ada RUP yang cocok' : 'Belum ada RUP', all.length ? 'Ubah tab atau filter.' : 'Tambah RUP sesuai isian SIRUP, atau impor laporan RUP dari Excel/CSV SIRUP.', !all.length && bisaTambah ? `<button class="btn gold mt" data-act="add">${ic('add', 'sm')}Tambah RUP</button>` : ''); return; }
      const tot = rows.reduce((a, r) => a + num(r.Pagu), 0);
      box.innerHTML = `<div class="tw"><table class="t" data-rup-tabel="${swa ? 'SWAKELOLA' : 'PENYEDIA'}"><thead><tr><th>Kode RUP</th><th>Nama paket</th><th class="n">Pagu (Rp)</th>${swa ? '<th>Tipe / penyelenggara</th><th>Waktu pelaksanaan</th>' : '<th>Jenis / metode</th><th>Waktu pemilihan</th>'}<th>Sumber dana</th><th class="c">Status</th><th>Paket</th></tr></thead><tbody>${rows.map((r) => {
        const sk = Store.get('subkeg', r.ID_SubKeg) || {}, p = RUP.paket(r.ID_RUP), siap = !p && Calc.verif(r) && RUP.snap(r) && RUP.bisaUbah(r);
        return `<tr class="click ${r.Jenis_Perubahan === 'PERUBAHAN' && !Calc.verif(r) ? 'flag' : ''}" data-id="${esc(r.ID_RUP)}"><td class="mono">${r.Kode_RUP ? esc(r.Kode_RUP) : '<span class="c-mut">belum ada</span>'}</td>
          <td style="min-width:240px"><b>${esc(r.Nama_Paket)}</b><span class="sub mono">${esc(sk.Kode_SubKeg || '')} · Rek. ${esc(r.Kode_Rekening)}</span>${r._pending ? '<span class="sub">menyimpan…</span>' : ''}</td><td class="n">${fmtN(r.Pagu)}</td>
          ${swa ? `<td>Tipe ${esc(r.Tipe_Swakelola || '-')}<span class="sub">${esc(DpaPilih.pot(r.Penyelenggara, 60))}</span></td><td>${esc(RUP.rentang(r.Pelaksanaan_Mulai, r.Pelaksanaan_Akhir))}</td>` : `<td>${esc(RUP.jenisPengadaan(r))}<span class="sub">${esc(r.Metode_Pemilihan || '-')}</span></td><td>${esc(RUP.rentang(r.Pemilihan_Mulai, r.Pemilihan_Akhir))}</td>`}
          <td>${esc(r.Sumber_Dana || '-')}</td><td class="c">${RUP.stChips(r)}</td>
          <td>${p ? `<a href="#/pengadaan?id=${esc(p.ID_Paket)}" data-stop>${esc(DpaPilih.pot(p.Nama_Paket, 34))}</a><span class="sub">${stChip(PK.ST, p.Status)}${p.Tunggu_RUP === 'YA' ? ' ' + chip('dibekukan', 'warn') : ''}</span>` : siap ? `<button class="btn sm" data-paket="${esc(r.ID_RUP)}">${ic('gavel', 'sm')}Buat paket</button>` : '<span class="mini c-mut">—</span>'}</td></tr>`; }).join('')}</tbody>
        <tfoot><tr><td colspan="2">Jumlah ${rows.length} paket</td><td class="n">${fmtN(tot)}</td><td colspan="5"></td></tr></tfoot></table></div>`;
    };
    draw();
    el.oninput = debounce((e) => { if (e.target.name === 'cari') { st.cari = e.target.value; draw(); } }, 120);
    el.onchange = (e) => { if (['bidang', 'vs'].indexOf(e.target.name) > -1) { st[e.target.name] = e.target.value; draw(); } };
    el.onclick = (e) => {
      if (e.target.closest('[data-stop]')) return;
      const t = e.target.closest('[data-tab]'); if (t) { st.tab = t.dataset.tab; history.replaceState(null, '', '#/rup'); App.refresh(); return; }
      const bp = e.target.closest('[data-paket]'); if (bp) { e.stopPropagation(); Pages.formPaket(null, RUP.kePaket(Store.get('rup', bp.dataset.paket))); return; }
      const a = e.target.closest('[data-act]');
      if (a) {
        const act = a.dataset.act;
        if (act === 'semua' || act === 'aktifSaja') { st.semua = act === 'semua'; App.refresh(); return; }
        if (act === 'add') return Pages.formRup(null, Object.assign({ Jenis_RUP: swa ? 'SWAKELOLA' : 'PENYEDIA' }, skAlur && Can.editKontrak(skAlur) ? { ID_SubKeg: skAlur.ID_SubKeg, Kode_Rekening: al.rek || '' } : {}));
        if (act === 'imp') return Impor.dialog({ target: 'rup', extra: { jenis: st.tab } });
        if (act === 'pdf') return RUP.cetakDaftar(saring(), swa, ketSaring());
        if (act === 'xls') return RUP.xlsDaftar(all.filter(saringSemua));
        return;
      }
      const r = e.target.closest('tr[data-id]'); if (r) App.go('#/rup?id=' + r.dataset.id);
    };
    /* Excel memuat kedua jenis dengan filter yang sama */
    const saringSemua = (r) => { const sk = Store.get('subkeg', r.ID_SubKeg) || {}, s = Verif.st(r), c = norm(st.cari);
      return (!skAlur || r.ID_SubKeg === skAlur.ID_SubKeg) && (!st.bidang || sameBidang(sk.Bidang, st.bidang)) && (!st.vs || (st.vs === 'MENUNGGU' ? !!Verif.tahap('rup', s) : st.vs === 'DITOLAK' ? (s === 'DITOLAK' || s === 'KEMBALI_KASI') : s === st.vs)) &&
        (!c || norm([r.Kode_RUP, r.Nama_Paket, r.Kode_Rekening, r.MAK, r.Penyelenggara, sk.Kode_SubKeg, sk.Nama_SubKegiatan].join(' ')).indexOf(c) > -1); };
  },

  /* ---------------- Detail RUP ---------------- */
  detail(el, q) {
    const r = Store.get('rup', q.id), sk = Store.get('subkeg', r.ID_SubKeg) || {}, bisa = RUP.bisaUbah(r), swa = RUP.swa(r), p = RUP.paket(r.ID_RUP);
    Alur.pilihRup(r);
    const beda = Calc.verif(r) ? [] : RUP.beda(r), snap = RUP.snap(r);
    const siapPaket = !p && Calc.verif(r) && snap && bisa;
    const acuan = RUP.acuanHtml(r.ID_SubKeg, r.Kode_Rekening, 0, r.ID_RUP);
    const kt = p && p.ID_Kontrak ? Store.get('kontrak', p.ID_Kontrak) : null, sp = p ? RUP.sp2dPaket(p.ID_Paket) : 0;
    el.innerHTML = Alur.bar('rup') + `<div class="row mb-s no-print"><a class="btn sm ghost" href="#/rup?tab=${swa ? 'SWAKELOLA' : 'PENYEDIA'}">${ic('left', 'sm')}Daftar RUP</a></div>` +
      ph({ eyebrow: 'RUP ' + (swa ? 'Swakelola · Tipe ' + (r.Tipe_Swakelola || '-') : 'Penyedia · ' + (r.Metode_Pemilihan || '-')) + (r.Kode_RUP ? ' · Kode RUP ' + r.Kode_RUP : ''), eyebrowIc: 'task', title: r.Nama_Paket,
        desc: `${esc(skLabel(sk))} · Rek. <span class="mono">${esc(r.Kode_Rekening)}</span> · Pagu <b>${rp(r.Pagu)}</b>`,
        acts: `${Verif.chip(r) || chip('Diverifikasi', 'ok')}<button class="btn" data-act="pdf">${ic('pdf', 'sm')}Cetak PDF</button><button class="btn" data-act="xls">${ic('excel', 'sm')}Excel</button>${bisa ? `<button class="btn" data-act="edit">${ic('edit', 'sm')}Ubah RUP</button>` : ''}${p ? `<a class="btn" href="#/pengadaan?id=${esc(p.ID_Paket)}">${ic('gavel', 'sm')}Buka paket</a>` : siapPaket ? `<button class="btn gold" data-act="paket">${ic('gavel', 'sm')}Buat Paket dari RUP</button>` : ''}` }) +
      Verif.banner('rup', r, bisa) +
      (beda.length ? `<div class="note warn mb" data-rup-beda>${ic('warn', 'sm')}<div><b>${r.Jenis_Perubahan === 'PENAMBAHAN' ? 'Penambahan pagu menunggu verifikasi' : 'Perubahan RUP menunggu verifikasi'}</b>${p ? (r.Jenis_Perubahan === 'PERUBAHAN' ? ' — paket "' + esc(DpaPilih.pot(p.Nama_Paket, 50)) + '" dibekukan; kontrak, progres, dan SP2D paket ditahan sampai RUP dan paket diverifikasi ulang.' : ' — paket tidak dibekukan; pagu paket naik setelah RUP diverifikasi.') : ''}<table class="t light mt-s"><thead><tr><th>Isian</th><th>Terakhir diverifikasi</th><th>Diusulkan</th></tr></thead><tbody>${beda.map((x) => `<tr><td>${esc(x[0])}</td><td>${esc(x[1])}</td><td><b>${esc(x[2])}</b></td></tr>`).join('')}</tbody></table></div></div>` : '') +
      (!snap && Calc.verif(r) ? '' : !snap ? `<div class="note info mb">${ic('info', 'sm')}<div>RUP ini belum pernah diverifikasi. Paket pengadaan baru dapat dibuat setelah RUP diverifikasi PIC (Kabid).</div></div>` : '') +
      `<div class="grid g-73"><div class="card"><div class="card-h"><h3>${ic('doc', 'sm')}Isian RUP (format SIRUP)</h3></div><div class="card-b">${RUP.detailHtml(r)}${r.Catatan ? `<p class="mini mt">Catatan: ${esc(r.Catatan)}</p>` : ''}</div></div>
        <div><div class="card mb"><div class="card-h"><h3>${ic('wallet', 'sm')}Pagu acuan</h3></div><div class="card-b">${acuan}<p class="mini mt-s" style="margin-bottom:0">Total RUP per kode rekening tidak boleh melebihi pagu RKA Final/DPA yang berlaku. Pagu RUP juga tidak boleh di bawah nilai kontrak atau total SP2D paketnya.</p></div></div>
          <div class="card"><div class="card-h"><h3>${ic('link', 'sm')}Rantai RUP → paket → ${swa ? 'SP2D' : 'kontrak → SP2D'}</h3></div><div class="card-b">${p ? `<dl class="kv"><dt>Paket</dt><dd><a href="#/pengadaan?id=${esc(p.ID_Paket)}">${esc(p.Nama_Paket)}</a> ${stChip(PK.ST, p.Status)} ${Verif.chip(p)}</dd>
            ${p.Tunggu_RUP === 'YA' ? `<dt>Status RUP</dt><dd>${chip('dibekukan — menunggu verifikasi RUP', 'warn')}</dd>` : ''}${p.Catatan_RUP ? `<dt>Catatan</dt><dd class="mini">${esc(p.Catatan_RUP)}</dd>` : ''}
            ${swa ? '<dt>Kontrak</dt><dd class="mini">Swakelola — tanpa kontrak</dd>' : `<dt>Kontrak</dt><dd>${kt ? `<a href="#/kontrak?id=${esc(kt.ID_Kontrak)}">${esc(kt.No_SPK || kt.Uraian_Pekerjaan)}</a> · ${rp(kt.Nilai_Kontrak)}` : '<span class="mini c-mut">belum ada</span>'}</dd>`}
            <dt>SP2D paket</dt><dd>${rp(sp)} <span class="mini">dari pagu ${rp(p.Pagu_Paket)} (${pct(num(p.Pagu_Paket) ? sp / num(p.Pagu_Paket) * 100 : 0)})</span></dd></dl>`
            : `<p class="mini" style="margin:0">${siapPaket ? 'RUP sudah diverifikasi dan siap dibuat paket.' : Calc.verif(r) && snap ? 'Belum menjadi paket.' : 'Paket dapat dibuat setelah RUP diverifikasi.'}</p>${siapPaket ? `<button class="btn gold mt-s" data-act="paket">${ic('gavel', 'sm')}Buat Paket dari RUP</button>` : ''}`}</div></div></div></div>`;
    el.onclick = (e) => {
      const t = e.target.closest('[data-act]'); if (!t) return;
      const a = t.dataset.act;
      if (a === 'edit') Pages.formRup(r);
      if (a === 'paket') Pages.formPaket(null, RUP.kePaket(r));
      if (a === 'pdf') RUP.cetakDetail([r]);
      if (a === 'xls') RUP.xlsDetail(r);
    };
  }
});

/* ---------------- Formulir RUP (Penyedia / Swakelola) ---------------- */
Pages.formRup = function (r, prefill) {
  const baru = !r; const s0 = S.settings;
  r = Object.assign({ Jenis_RUP: 'PENYEDIA', Sumber_Dana: 'APBD', KLPD: s0.RUP_KLPD || 'Kota Balikpapan', Satuan_Kerja: s0.RUP_SATKER || 'DINAS PERHUBUNGAN', Lokasi_Provinsi: 'Kalimantan Timur', Lokasi_Kota: 'Balikpapan (Kota)', Volume: '1 Paket',
    PDN: 'YA', Usaha_Kecil: 'YA', SPP_Ekonomi: 'TIDAK', SPP_Sosial: 'TIDAK', SPP_Lingkungan: 'TIDAK', Pra_DIPA: 'TIDAK', Tipe_Swakelola: '1' }, r || {}, prefill || {});
  const sks = S.t.subkeg.filter((s) => (Can.editKontrak(s) && Calc.verif(s)) || s.ID_SubKeg === r.ID_SubKeg).sort(byKey('Kode_SubKeg'));
  if (!sks.length) { toast('Belum ada Sub Kegiatan terverifikasi di bidang Anda. Impor RKA Final/DPA di Perencanaan lebih dulu.', 'warn'); return; }
  const stLama = baru ? '' : Verif.st(r), p = baru ? null : RUP.paket(r.ID_RUP);
  const yt = (name, label, span) => fld({ name, label, type: 'select', value: r[name] || 'TIDAK', span: span || 's4', opts: [['YA', 'Ya'], ['TIDAK', 'Tidak']] });
  const bln = (name, label, span) => fld({ name, label, type: 'month', value: r[name] || '', span: span || 's3' });
  const m = modal({ title: baru ? 'Tambah RUP' : 'Ubah RUP ' + (r.Kode_RUP || ''), icon: 'task', size: 'lg',
    body: `<div id="rVerifInfo"></div>${p ? `<div class="note ${p.ID_Kontrak ? 'warn' : 'info'} mb-s">${ic('info', 'sm')}<div>RUP ini sudah menjadi paket <b>${esc(p.Nama_Paket)}</b>. Mengubah Sub Kegiatan, rekening, nama, Kode RUP, jenis, jenis pengadaan, atau metode <b>membekukan paket</b> sampai RUP diverifikasi; paket lalu ikut berubah dan diverifikasi ulang. Menaikkan pagu saja (penambahan) tidak membekukan.</div></div>` : ''}
      <form class="fg" id="fRup"><div class="sect">Jenis & dasar anggaran</div>
      ${fld({ name: 'Jenis_RUP', label: 'Jenis RUP', type: 'select', value: r.Jenis_RUP, span: 's4', req: true, opts: [['PENYEDIA', 'Penyedia'], ['SWAKELOLA', 'Swakelola']] })}
      ${fld({ name: 'Kode_RUP', label: 'Kode RUP (SIRUP)', value: r.Kode_RUP, span: 's4', ph: 'mis. 62110166', max: 12, hint: 'Boleh kosong saat draf; wajib sebelum diajukan.' })}
      ${fld({ name: 'Sumber_Dana', label: 'Sumber dana', value: r.Sumber_Dana, span: 's4', max: 100 })}
      ${fld({ name: 'ID_SubKeg', label: 'Sub Kegiatan', type: 'select', value: r.ID_SubKeg, req: true, opts: [['', '— pilih —']].concat(sks.map((s) => [s.ID_SubKeg, skLabel(s) + (s.Jenis_Versi === 'RKA_FINAL' ? ' · RKA Final' : '')])) })}
      <div class="f" id="rDpa"></div>
      <div class="f s6"><label for="rRek">Kode rekening <span class="req">*</span></label><input class="in mono" id="rRek" name="Kode_Rekening" list="rRekList" value="${esc(r.Kode_Rekening || '')}" placeholder="5.1.02.01.001.00031" autocomplete="off"><datalist id="rRekList"></datalist><div class="hint">Satu RUP satu kode rekening; satu rekening boleh beberapa RUP.</div><div class="err-m"></div></div>
      ${fld({ name: 'Pagu', label: 'Pagu RUP', type: 'rp', value: r.Pagu, span: 's6', req: true })}
      <div class="f" id="rAcuan"></div>
      ${fld({ name: 'Nama_Paket', label: 'Nama paket', value: r.Nama_Paket, req: true, max: 400, hint: 'Sama dengan nama paket di SIRUP.' })}
      ${fld({ name: 'MAK', label: 'MAK', value: r.MAK, span: 's6', ph: 'otomatis: Kode Sub Kegiatan + kode rekening', hint: 'Kosongkan agar terisi otomatis.' })}${fld({ name: 'Volume', label: 'Volume pekerjaan', value: r.Volume, span: 's6', max: 100 })}
      ${fld({ name: 'Uraian', label: 'Uraian pekerjaan', type: 'textarea', rows: 2, value: r.Uraian, max: 3000 })}
      ${fld({ name: 'Spesifikasi', label: 'Spesifikasi pekerjaan', type: 'textarea', rows: 2, value: r.Spesifikasi, max: 5000, span: 'rp-py' })}
      <div class="sect">Lokasi & satuan kerja</div>
      ${fld({ name: 'KLPD', label: 'Nama KLPD', value: r.KLPD, span: 's6' })}${fld({ name: 'Satuan_Kerja', label: 'Satuan kerja', value: r.Satuan_Kerja, span: 's6' })}
      ${fld({ name: 'Lokasi_Provinsi', label: 'Provinsi', value: r.Lokasi_Provinsi, span: 's4' })}${fld({ name: 'Lokasi_Kota', label: 'Kabupaten/Kota', value: r.Lokasi_Kota, span: 's4' })}${fld({ name: 'Lokasi_Detail', label: 'Detail lokasi', value: r.Lokasi_Detail, span: 's4', ph: 'mis. Kantor Dinas Perhubungan' })}
      <div class="sect rp-py">Penyedia: pengadaan</div>
      ${fld({ name: 'Jenis_Pengadaan', label: 'Jenis pengadaan', type: 'select', value: r.Jenis_Pengadaan || 'BARANG', span: 's6 rp-py', opts: Object.keys(PK.JENIS).map((k) => [k, PK.JENIS[k]]) })}${fld({ name: 'Metode_Pemilihan', label: 'Metode pemilihan', type: 'select', value: r.Metode_Pemilihan || '', span: 's6 rp-py', opts: [['', '— pilih —']].concat(K.METODE_RUP.map((x) => [x, x])) })}
      ${yt('PDN', 'Produk dalam negeri', 's3 rp-py')}${yt('Usaha_Kecil', 'Usaha kecil/koperasi', 's3 rp-py')}${yt('Pra_DIPA', 'Pra DIPA/DPA', 's3 rp-py')}${fld({ name: 'Tgl_Umumkan', label: 'Tanggal umumkan paket', type: 'date', value: r.Tgl_Umumkan, span: 's3' })}
      <div class="f rp-py"><label>Pengadaan berkelanjutan</label></div>${yt('SPP_Ekonomi', 'Aspek ekonomi', 's4 rp-py')}${yt('SPP_Sosial', 'Aspek sosial', 's4 rp-py')}${yt('SPP_Lingkungan', 'Aspek lingkungan', 's4 rp-py')}
      <div class="sect rp-py">Penyedia: jadwal (bulan)</div>
      ${bln('Pemanfaatan_Mulai', 'Pemanfaatan mulai', 's3 rp-py')}${bln('Pemanfaatan_Akhir', 'Pemanfaatan akhir', 's3 rp-py')}${bln('Kontrak_Mulai', 'Pelaksanaan kontrak mulai', 's3 rp-py')}${bln('Kontrak_Akhir', 'Pelaksanaan kontrak akhir', 's3 rp-py')}
      ${bln('Pemilihan_Mulai', 'Pemilihan penyedia mulai', 's3 rp-py')}${bln('Pemilihan_Akhir', 'Pemilihan penyedia akhir', 's3 rp-py')}
      <div class="sect rp-sw">Swakelola</div>
      ${fld({ name: 'Tipe_Swakelola', label: 'Tipe swakelola', type: 'select', value: r.Tipe_Swakelola || '1', span: 's6 rp-sw', opts: Object.keys(K.TIPE_SWAKELOLA).map((k) => [k, K.TIPE_SWAKELOLA[k]]) })}
      ${fld({ name: 'Penyelenggara', label: 'Penyelenggara swakelola', value: r.Penyelenggara, span: 's6 rp-sw rp-pen', ph: 'mis. [K26] Kementerian Perhubungan · Direktorat …', hint: 'Tipe 1 otomatis satuan kerja sendiri.' })}
      ${fld({ name: 'Kegiatan', label: 'Kegiatan', value: r.Kegiatan, span: 'rp-sw', ph: 'kosong = nama Sub Kegiatan' })}
      ${bln('Pelaksanaan_Mulai', 'Pelaksanaan mulai', 's6 rp-sw')}${bln('Pelaksanaan_Akhir', 'Pelaksanaan akhir', 's6 rp-sw')}
      ${fld({ name: 'Catatan', label: 'Catatan (opsional)', type: 'textarea', rows: 2, value: r.Catatan, max: 1000 })}</form>`,
    foot: `${!baru && !p && RUP.bisaUbah(r) && (!RUP.snap(r) || Can.verifPPK(Store.get('subkeg', r.ID_SubKeg))) ? `<button class="btn danger" data-del style="margin-right:auto">${ic('trash', 'sm')}Hapus</button>` : ''}<button class="btn" data-x>Batal</button><button class="btn" data-save="draf">${ic('save', 'sm')}<span>Simpan draf</span></button><button class="btn pri" data-save="ajukan">${ic('send', 'sm')}<span>Simpan & ajukan</span></button>` });
  const f = m.el.querySelector('#fRup');
  const tombolVerif = () => {
    const skx = Store.get('subkeg', f.ID_SubKeg.value), fi = Verif.formInfo('rup', skx, stLama, r.Catatan_Verifikasi);
    const bD = m.el.querySelector('[data-save=draf]'); bD.classList.toggle('hidden', !fi.draf); bD.querySelector('span').textContent = fi.lblDraf;
    m.el.querySelector('[data-save=ajukan] span').textContent = fi.lblAju; m.el.querySelector('#rVerifInfo').innerHTML = fi.info;
  };
  const vis = () => { const sw = f.Jenis_RUP.value === 'SWAKELOLA';
    $$('.rp-py', m.el).forEach((x) => x.classList.toggle('hidden', sw)); $$('.rp-sw', m.el).forEach((x) => x.classList.toggle('hidden', !sw));
    $$('.rp-pen', m.el).forEach((x) => x.classList.toggle('hidden', !sw || f.Tipe_Swakelola.value === '1')); };
  const paguNow = () => num(String(f.Pagu.value || '').replace(/\./g, '').replace(',', '.'));
  const drawAcuan = () => { m.el.querySelector('#rAcuan').innerHTML = RUP.acuanHtml(f.ID_SubKeg.value, f.Kode_Rekening.value.trim(), paguNow(), r.ID_RUP); };
  const drawRek = () => { const id = f.ID_SubKeg.value; m.el.querySelector('#rRekList').innerHTML = (id ? Calc.rekPagu(id) : []).map((x) => `<option value="${esc(x.Kode_Rekening)}">${esc(DpaPilih.pot(x.Uraian, 80))} — ${esc(rp(x.Pagu))}</option>`).join(''); };
  let paguAuto = null;
  const drawDpa = (idSk) => DpaPilih.pasang(m.el.querySelector('#rDpa'), idSk, { input: f.Nama_Paket, labelPakai: 'sudah ada RUP', saringRutin: true,
    pakai: new Set(RUP.list().filter((x) => x.ID_SubKeg === idSk && x.ID_RUP !== r.ID_RUP).map((x) => norm(x.Nama_Paket))),
    isi: (o) => { f.Nama_Paket.value = o.uraian; f.Kode_Rekening.value = o.kode;
      const a = RUP.acuan(idSk, o.kode, r.ID_RUP), sisa = a && a.perRek && a.ada ? Math.max(0, Math.round(a.pagu - a.lain)) : null, now = paguNow();
      let j = Math.round(o.jumlah); if (sisa != null && (!j || j > sisa)) j = sisa;
      if (j > 0 && (!now || now === paguAuto)) { f.Pagu.value = fmtN(j); paguAuto = j; }
      drawAcuan(); } });
  tombolVerif(); vis(); drawRek(); drawAcuan(); drawDpa(r.ID_SubKeg);
  m.el.addEventListener('input', (e) => { if (e.target.name === 'Pagu' || e.target.name === 'Kode_Rekening') drawAcuan(); });
  m.el.addEventListener('change', (e) => {
    const n = e.target.name;
    if (n === 'Jenis_RUP' || n === 'Tipe_Swakelola') vis();
    if (n === 'ID_SubKeg') { tombolVerif(); drawRek(); drawDpa(e.target.value); drawAcuan(); }
    if (n === 'Kode_Rekening') drawAcuan();
  });
  const simpan = (ajukan) => {
    const sw = f.Jenis_RUP.value === 'SWAKELOLA';
    const urut = (a, b, lbl) => (x, v) => (v[a] && v[b] && v[b] < v[a] ? lbl + ': bulan akhir sebelum bulan mulai.' : '');
    const rules = { ID_SubKeg: req('Sub Kegiatan'), Nama_Paket: req('Nama paket'), Kode_Rekening: (x) => (!/^\d+(\.\d+){3,}$/.test(String(x || '').replace(/\s+/g, '')) ? 'Satu kode rekening angka bertitik, mis. 5.1.02.01.001.00031.' : ''),
      Pagu: (x) => (x > 0 ? '' : 'Pagu RUP harus lebih dari 0.'), Kode_RUP: (x) => (x && !/^\d{6,12}$/.test(String(x).replace(/\s+/g, '')) ? 'Kode RUP hanya angka 6–12 digit seperti di SIRUP.' : ajukan && !x ? 'Isi Kode RUP dari SIRUP sebelum diajukan.' : '') };
    if (sw) Object.assign(rules, { Penyelenggara: (x, v) => (v.Tipe_Swakelola !== '1' && !x ? 'Penyelenggara wajib untuk tipe ' + v.Tipe_Swakelola + '.' : ''), Pelaksanaan_Akhir: urut('Pelaksanaan_Mulai', 'Pelaksanaan_Akhir', 'Pelaksanaan') });
    else Object.assign(rules, { Metode_Pemilihan: req('Metode pemilihan'), Pemanfaatan_Akhir: urut('Pemanfaatan_Mulai', 'Pemanfaatan_Akhir', 'Pemanfaatan'), Kontrak_Akhir: urut('Kontrak_Mulai', 'Kontrak_Akhir', 'Jadwal kontrak'), Pemilihan_Akhir: urut('Pemilihan_Mulai', 'Pemilihan_Akhir', 'Jadwal pemilihan') });
    const v = validate(m.el, rules); if (!v) return;
    v.Kode_Rekening = v.Kode_Rekening.replace(/\s+/g, ''); v.Kode_RUP = String(v.Kode_RUP || '').replace(/\s+/g, '');
    const a = RUP.acuan(v.ID_SubKeg, v.Kode_Rekening, r.ID_RUP);
    if (a && !a.rka && a.perRek && !a.ada) { toast('Kode rekening ' + v.Kode_Rekening + ' tidak ada di rincian ' + a.label + '.', 'warn'); return; }
    if (a && !a.rka && a.pagu - a.lain - v.Pagu < -0.5) { toast(`Total RUP ${a.perRek ? 'rekening ini' : 'Sub Kegiatan'} menjadi ${rp(a.lain + v.Pagu)}, melebihi pagu ${a.label} ${rp(a.pagu)}.`, 'warn'); return; }
    const data = Object.assign({}, v, { ajukan: !!ajukan }); if (!baru) data.ID_RUP = r.ID_RUP;
    const temp = Object.assign({}, r, v, { Tahun: S.tahun }); delete temp._pending; if (baru) delete temp.ID_RUP;
    m.close();
    mutate('rup.simpan', data, { table: 'rup', temp, retry: () => Pages.formRup(baru ? null : r, v), onOk: (d) => { if (d.paket) Store.upsert('pengadaan', d.paket); if (baru && d.row) App.go('#/rup?id=' + d.row.ID_RUP); } });
  };
  m.el.querySelectorAll('[data-save]').forEach((b) => { b.onclick = () => simpan(b.dataset.save === 'ajukan'); });
  const d = m.el.querySelector('[data-del]');
  if (d) d.onclick = async () => { if (!(await confirmBox(`Hapus RUP <b>${esc(r.Nama_Paket)}</b>?`, { danger: true, ok: 'Hapus' }))) return; m.close(); App.go('#/rup');
    mutate('rup.hapus', { ID_RUP: r.ID_RUP }, { optimistic: () => { const o = Store.remove('rup', r.ID_RUP); return () => Store.upsert('rup', o); }, okMsg: 'RUP dihapus.' }); };
};
