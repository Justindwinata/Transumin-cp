# Penyederhanaan laporan dan pemulihan penumpang

Perubahan dipasang pada build produksi lokal https://127.0.0.1:3302 pada 22 November 2026, branch codex/downloads-local-stability. Checkout aktif berada di Downloads/TRANSUM-IN-NEXUS-TAKEOVER.

Konfirmasi laporan diringkas menjadi satu kalimat tanpa UUID. Formulir menutup setelah pengiriman berhasil dan ketika memuat laporan tersimpan. Riwayat, identitas laporan, serta tombol muat ulang per laporan tetap dapat dibuka. Status pemeriksaan laporan tetap dibedakan dari kondisi layanan dan masa berlaku pembatasan.

Kartu gangguan memprioritaskan layanan serta nama titik terdampak, masa berlaku dalam WIB, dan tindakan pencarian pengganti. Informasi koneksi normal dan instruksi berulang dihapus dari tampilan utama. Rincian observasi, sumber, serta provenance tersedia di disclosure yang memiliki penanda buka-tutup.

Hasil pemulihan memprioritaskan titik keberangkatan, durasi, urutan moda, dan tombol penerimaan. Struktur tahap, perbandingan FULL REPLAN/NEXUS, alasan algoritma, snapshot, dan UUID dipindahkan ke detail analisis. Perhitungan mesin rute dan kontrak penerimaan tetap memakai API yang berlaku. Kondisi tanpa alternatif memiliki satu pesan dan tombol pencarian ulang. Tombol pencarian awal disembunyikan ketika hasil untuk dampak yang sama sudah tersedia.

Ukuran isi utama 14px, judul bagian 16–18px, kontrol interaksi minimal 44px, dan isian ponsel 16px. Panel desktop memakai padding 16 × 20px. Penyedia kendaraan menjadi disclosure sekunder dengan tombol 88 × 44px dan gambar 70 × 26px. Nama tujuan generik ditampilkan sebagai titik tujuan di peta tanpa mengarang nama tempat. Salin tujuan tetap menyertakan koordinat yang tersedia.

## Bukti eksekusi

Playwright CLI menjalankan Chrome dengan context penumpang dan admin terisolasi melalui apps/web/scripts/compact-disruptions.playwright.js. Respons rute berasal dari OTP/API historis 2 Oktober 2026, dengan laporan berlabel SIMULASI UJI.

| Pemeriksaan                                                                                      | Hasil                                      |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| Build produksi, smoke OTP/API, LOCAL_PASSENGER_READY                                             | PASS                                       |
| Typecheck web, lint repo, format berkas perubahan, diff whitespace                               | PASS                                       |
| Unit/contract test web                                                                           | PASS, 103 tes                              |
| Laporan terkirim dan formulir menutup                                                            | PASS                                       |
| Buka-tutup formulir melalui fokus keyboard dan Enter                                             | PASS                                       |
| Laporan belum diverifikasi tidak membatasi perjalanan                                            | PASS, dibaca dari API alerts               |
| Laporan ditemukan dan dibuka oleh admin                                                          | PASS                                       |
| Durasi 4/61 menit dan bukti berumur lebih dari 30 menit ditolak                                  | PASS                                       |
| Pembatasan admin 5 menit dan masa berlaku WIB terlihat                                           | PASS                                       |
| Pemulihan aktual 6H ke alternatif 6A, diterima, refresh, histori tahap pertama utuh, selesai 4/4 | PASS                                       |
| UI tanpa alternatif dan tanpa tombol penerimaan                                                  | PASS pada fixture respons NO_PATH sintetis |
| Tombol provider memenuhi ukuran dan tujuan berhasil disalin ke clipboard                         | PASS                                       |
| Tidak ada overflow horizontal pada lebar 320, 390, 768, 1280, 1440px                             | PASS                                       |
| JavaScript pageerror selama acceptance penumpang                                                 | Tidak ditemukan                            |
| Penutupan pembatasan sintetis dan verifikasi restriction_active false                            | PASS                                       |

Kasus NO_PATH hanya membuktikan rendering UI. Test mengubah respons proposal yang sudah diterima dari server menjadi NO_PATH, lalu melepas override dan meminta proposal terbaru melalui API sebelum penerimaan aktual. Ini bukan bukti bahwa mesin rute menghasilkan NO_PATH untuk pasangan Gambir–Pejaten.

Log berada di .release-evidence/compact-final-browser.log, compact-final-runtime.log, compact-tests.log, compact-typecheck.log, compact-lint.log, compact-format.log, dan compact-diff-check.log. Screenshot utama compact-alert-desktop.png, compact-report-mobile.png, compact-no-path-desktop.png, compact-no-path-mobile.png, compact-handoff-desktop.png, dan compact-recovery-mobile.png berada di direktori yang sama.

Reproduksi dilakukan dengan pnpm passenger:local, tunggu LOCAL_PASSENGER_READY, buka Chrome melalui playwright-cli -s=compact-report open --browser=chrome, kemudian jalankan playwright-cli -s=compact-report run-code --filename apps/web/scripts/compact-disruptions.playwright.js. Periksa bagian Result dan pastikan tidak ada blok Error pada keluaran CLI.

Cakupan kelulusan adalah perubahan UI lokal ini. Data tetap historis. GPS fisik, UAT publik, dan sumber operator produksi tidak divalidasi ulang pada pekerjaan ini. Rilis publik tetap NO-GO sampai dependensi tersebut dibuktikan. Sebelum pergantian runtime, dump sesi lokal disimpan dan daftar arsipnya diperiksa agar data sesi sebelumnya tetap dapat dipulihkan.
