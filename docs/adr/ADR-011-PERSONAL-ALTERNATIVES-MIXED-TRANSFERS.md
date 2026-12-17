# ADR-011 — Alternatif pribadi dan perpindahan ke kendaraan daring

Tanggal 25 November 2026. Keputusan implementasi lokal mengikuti instruksi Product Owner pada sesi ini. Asumsi numerik merupakan kebijakan skenario sementara, bukan parameter hasil penelitian atau ETA penyedia. Publikasi layanan tetap mengikuti gate data, keamanan, dan UAT yang berlaku.

## Masalah dan keputusan

Laporan penumpang tidak harus menjadi penutupan layanan agar pemilik laporan dapat mencari alternatif. `PersonalAlternativesService` membaca laporan yang dimiliki sesi, memastikan entitas masih dipakai pada sisa perjalanan, dan meminta planner menghindari entitas serta trayek terkait untuk permintaan itu saja. Tidak ada perubahan verifikasi laporan, proyeksi operasional, atau pembatasan bagi pengguna lain. Status masih di kendaraan meminta penumpang mengonfirmasi turun dan menyelesaikan tahap sebelum menghitung dari batas tahap berikutnya. GPS yang belum teruji tidak digunakan untuk mengarang posisi baru.

Perjalanan lanjutan pribadi diaktifkan memakai kontrak aktivasi yang berlaku sebagai perjalanan baru. Segmen, progress, dan waktu milik perjalanan sebelumnya tetap tersimpan dan dapat dibaca dengan kepemilikan yang sama. Ini tidak menggabungkan counter progress dua perjalanan. Recovery terverifikasi yang lama, kontrak penerimaannya, dan metode evaluasi Full Replan/State-Aware Repair dipertahankan.

Kombinasi angkutan umum dan kendaraan daring berjalan sebagai layanan tambahan. `MixedOptionsService` membaca halte antara dari hasil router, memilih maksimal tiga kandidat tersebar pada urutan halte, lalu meminta planner menghitung ulang prefix angkutan umum menuju setiap titik. Waktu tiba halte tidak diinterpolasi dari jumlah pemberhentian. Hasil dibatasi kandidat yang berhasil dirutekan, bukan optimasi global seluruh halte. Pada pencarian yang terkait laporan, asal, waktu, snapshot, dan pengecualian diturunkan kembali dari perjalanan milik pemilik laporan.

`OtpJourneyRoutingAdapter.estimateRoadTransfer` memakai query direct CAR pada graf termanifestasi yang sama. Metode ini terpisah dari normalisasi moda transit dan tidak memasukkan CAR atau nama penyedia ke kontrak leg transit yang dibekukan. Durasi jalan dipakai sebagai ESTIMATED, bukan kendaraan tersedia, waktu jemput teramati, trafik langsung, atau tarif resmi.

Model memakai asumsi jemput 300 detik dan buffer pindah 300 detik. Perbandingan memakai waktu absolut agar prefix yang berangkat lebih lambat tidak memperoleh keuntungan semu.

`perkiraan_tiba = akhir_prefix_terjadwal + buffer_pindah + asumsi_jemput + durasi_jalan_model`

`potensi_hemat = tiba_transit_penuh_tercepat_yang_ditemukan - perkiraan_tiba`

UI membulatkan secara konservatif per komponen. Jika pengguna memasukkan estimasi jemput + perjalanan dari penyedia, input tersebut menggantikan komponen model jalan + asumsi jemput. Buffer pindah tetap dinyatakan. Hasil tetap perkiraan; tidak ada klaim penghematan aktual sebelum pengamatan lapangan.

Bagian angkutan umum menuju kandidat dapat diaktifkan dan dijalankan dengan planner/progress yang berlaku. Setelah selesai, UI membuka handoff ke penyedia. Metadata titik jemput/tujuan diikat ke ID perjalanan dan expiry 12 jam pada perangkat. Metadata disimpan lagi saat continuation pribadi mengganti prefix yang sama. Ini bukan sinkronisasi multi-perangkat atau persistensi leg kendaraan daring pada database. Pemesanan dan perjalanan penyedia tetap manual. Kuota penyimpanan perangkat yang gagal menyisakan metadata pada memori sesi serta pemberitahuan agar lokasi disalin.

## Kontrak, pemisahan peran, dan dampak

Endpoint tambahan adalah POST `/api/v1/passenger-reports/{reportId}/alternatives`, `/api/v1/journeys/mixed-options`, dan `/api/v1/journeys/road-estimates`. Kontrak diterbitkan pada OpenAPI dan tipe klien diturunkan darinya. Batas road-estimates 1–3 kandidat dan koordinat regional tervalidasi. Prefix discovery melakukan maksimal satu pencarian baseline dan tiga cabang. Respons titik selalu memakai nama field canonical `otp_stop_id`.

Tidak diperlukan migrasi atau grant database baru. Sumber mentah dan hasil penelitian tidak diubah. Student A tetap memiliki integrasi jaringan/spasial dan kebenaran mobility state. Student B memiliki orkestrasi perjalanan, alternatif pribadi, dan handoff produk. Layanan operator dan admin tetap menentukan pembatasan bersama.

```mermaid
flowchart LR
  R[Laporan tersimpan] --> P[Alternatif pribadi pemilik]
  P --> T{Transit pengganti ditemukan}
  T -->|Ya| C[Perjalanan lanjutan baru]
  T -->|Tidak| H[Pilihan penyedia dan salin lokasi]
  R --> A[Verifikasi admin]
  A --> G[Pembatasan bersama sesuai bukti dan expiry]
```

## Batas data dan kelayakan publik

Data transit lokal tetap memakai layanan historis 2 Oktober 2026. Akses jemput, keselamatan ruas/bencana, trafik, driver, harga, dan booking belum diverifikasi oleh model jalan. Kondisi tersebut harus dikonfirmasi pada penyedia. Penyedia tidak menerima lokasi secara otomatis melalui tombol situs resminya; salin lokasi merupakan tindakan pengguna.

Sumber resmi yang diperiksa adalah [panduan booking Gojek](https://www.gojek.com/id-id/help/goride/bagaimana-cara-memesan-transportasi-motor), [GrabMaps Routes](https://developer.maps.grab.com/documentation/routes), dan [MyBluebird](https://www.bluebirdgroup.com/mybluebird). Routing API GrabMaps bukan bukti adanya akses ETA pengemudi Grab atau kewenangan booking. Kredensial/kemitraan dan kontrak kemampuan penyedia tetap dependensi untuk integrasi otomatis tersebut.

Rilis publik NO-GO sampai jadwal berlaku, data operator/freshness, GPS fisik, UAT per peran, dan kebutuhan persistensi/privacy handoff dibuktikan. Tidak ada perubahan metode penelitian yang dinyatakan selesai melalui ADR ini. Pemulihan kode dilakukan dengan melepas endpoint/komponen tambahan; tidak ada down migration atau penghapusan histori.
