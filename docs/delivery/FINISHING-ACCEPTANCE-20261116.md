# Acceptance lokal TRANSUM-IN NEXUS

Branch `codex/downloads-local-stability`. Jadwal historis **2 Oktober 2026**, Asia/Jakarta. Snapshot lokal yang diuji `43fb9a29-0c89-5c72-8826-e3dc2adcfb1f`. Semua laporan dan skenario uji berlabel **SIMULASI UJI**. OTP, API, PostgreSQL/PostGIS, dan antarmuka web berjalan lokal. Aplikasi memakai database scratch terpisah dari database sumber.

## Temuan dan perubahan

- **FR-011 skenario.** Playwright mereproduksi HTTP 500. Role runtime tidak memiliki INSERT ke `simulation.scenario`. Template grant kini menyediakan akses tulis terbatas untuk skenario, run, override, dan hasil. Otorisasi endpoint tetap memerlukan operator atau admin. ID ruas trayek dan ID entitas mobilitas adalah dua identitas berbeda. Katalog mengembalikan keduanya sehingga formulir skenario mengirim identitas yang tepat. Run menolak snapshot yang tidak final atau tidak memuat entitas aksi.
- **FR-011 arsip eksperimen.** `research.experiment_run` tidak ditemukan oleh pemeriksaan katalog database sebagai owner. Rangkaian migrasi yang tersedia tidak memasang tabel tersebut. Arsip memiliki status eksplisit dan dapat dibedakan dari daftar run, detail, serta perbandingan simulasi yang bekerja melalui skema `simulation`. Algoritme simulasi asli dipertahankan. Snapshot lokal hanya memuat sebagian jaringan untuk demo, sehingga perbandingan ini tidak membuktikan dampak jaringan operasional penuh.
- **FR-001/009 UI.** Warna dan hierarki tujuan tahap mengikuti referensi HTML. Tombol pencarian berada di atas navigasi bawah pada ponsel selama hasil belum tampil. Hasil ranking tidak dipaksa berbeda bila kandidat terbaik sama. Validasi koordinat dan pengendalian respons pencarian yang kedaluwarsa tetap memakai logika yang ada.
- **FR-007 operator.** Bagian layanan, nama perhentian, ruas terdampak, panjang celah dan alasan ketiadaan estimasi tampil langsung. Provenance dan JSON tersedia dalam detail. Uji 3E dan 6H menghasilkan status yang berbeda, dengan estimasi kendaraan kosong.
- **Admin.** Input waktu observasi dibaca sebagai WIB terlepas dari zona perangkat.

## Reproduksi

Nyalakan Docker Desktop dan PostgreSQL proyek, jalankan `pnpm otp:start` lalu `pnpm passenger:local`. Gunakan runtime scratch yang menampilkan `LOCAL_PASSENGER_READY` pada `https://127.0.0.1:3302`.

```sh
pnpm check:source
playwright-cli -s=tnx-operator-final open --browser=chrome
playwright-cli -s=tnx-operator-final run-code --filename apps/web/scripts/finishing-operator.playwright.js
playwright-cli -s=tnx-passenger-final open --browser=chrome
playwright-cli -s=tnx-passenger-final run-code --filename apps/web/scripts/finishing-passenger.playwright.js
```

Jalankan skrip browser hanya pada runtime scratch lokal yang baru dibuat. Skrip memakai context terpisah, akun SAMPLE, membuat catatan simulasi, serta menutup pembatasan yang dibuatnya. Bukti lokal di `.release-evidence/redesign-*`. Periksa log kesehatan dan ketersediaan jadwal sebelum mengulangi pengujian.

## Hasil pengujian

| Kasus | Status | Bukti |
|---|---|---|
| Baseline pembuatan skenario dan arsip | FAIL terpisah | HTTP 500 pada skenario dan `EXPERIMENT_SCHEMA_NOT_INSTALLED` pada arsip. |
| Skenario melalui pemilih ruas 3E | PASS | Operator login, membuat skenario, menjalankan dua run `COMPLETED`, Membandingkan dan membuka hasil. Snapshot yang tidak dikenal ditolak dengan 422. |
| Analisis banjir 3E dan 6H | PASS | 3E Arah 2, Simpang Jln. Malibu Raya → Sekolah Pah Tsung, perlu verifikasi operator. 6H Sbr. St. Gambir → Galeri Nasional, data belum cukup. Kedua hasil tanpa estimasi kendaraan. |
| Planner ponsel dan koordinat | PASS | Tombol Cari perjalanan terlihat saat halaman dibuka pada lebar 390 px. Fokus keyboard terlihat. Input kosong, NaN, lintang 91 dan bujur 181 ditolak sebelum permintaan rute. |
| Peringkat desktop | PASS | Empat pilihan diaktifkan dari UI dan masing-masing menghasilkan tiga kandidat. Untuk tiga urutan berbasis satu metrik, hasil pertama memiliki metrik minimum di antara kandidat yang ditampilkan. Skor Seimbang pada kandidat yang tidak ditampilkan tidak dihitung ulang dari UI. |
| GPS simulasi browser | PASS | Injeksi geolokasi berlabel simulasi menampilkan status izin ditolak dan akurasi rendah. |
| Gambir → Pejaten, recovery 6H → 6A | PASS | Fixture Gambir → Pejaten pada 08.00, pilih 6H. Jeda/lanjut panduan. Laporan tersimpan belum terverifikasi dan dapat dibuka admin. Durasi 4/61 menit dan bukti 31 menit ditolak. Pembatasan 5 menit menghasilkan alternatif 6A. Segmen pertama yang sudah selesai tetap identik setelah penerimaan dan refresh. Rute selesai 4/4. Pembatasan sintetis diakhiri dan diverifikasi tidak aktif. |
| Gate sumber | PASS | `pnpm check:source` mencakup lint, tipe, 103 tes web, 146 tes API, 3 tes skrip, kontrak metadata, OpenAPI, format dan build. Build lokal terakhir juga lulus smoke OTP dengan tiga pilihan. |
| Gate artefak lengkap | FAIL | `pnpm data:contracts:check` menemui ENOENT pada `data/raw/osm/2026-09-30/source/java-260929.osm.pbf`. |
| Arsip riset, GPS fisik, live feed, staging publik | BLOCKED | Tabel arsip resmi, perangkat lapangan, feed berizin, dan staging belum tersedia untuk dibuktikan pada instalasi ini. |
| Kombinasi acceptance lainnya | NOT VERIFIED | Semua metode input positif di UI, penolakan arah campuran dan ketidakcocokan ID simulasi, opsi penghubung, batas atas 60 menit valid, pencabutan dan expiry, alternatif tanpa transit/salin, cap waktu histori, serta audit kontras dan asisten belum diuji ulang lengkap melalui Playwright CLI. |

## Keputusan

**GO terbatas untuk demo historis** menggunakan dataset dan skenario uji yang disebutkan. **GO terbatas untuk UAT operator internal** pada peta snapshot, pembuatan skenario, hasil/perbandingan simulasi, dan analisis banjir sebagai dukungan keputusan. Arsip eksperimen dan evaluasi cakupan jaringan produksi belum menjadi bagian kelulusan tersebut.

**NO-GO publik.** Masih diperlukan jadwal layanan yang berlaku, hak penggunaan produksi untuk data rail dan distribusi graf OTP, feed operator serta pemeriksaan timestamp/cakupan dan perilaku saat data basi, GPS perangkat fisik, UAT per peran, dan infrastruktur staging/VPS dengan DNS, TLS, izin runtime, pemulihan database, serta pengujian keamanan dan kinerja.
