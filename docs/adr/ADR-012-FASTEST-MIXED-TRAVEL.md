# ADR-012 — Kombinasi transit + ojol pada gaya Tercepat

Tanggal 1 Desember 2026. Instruksi Product Owner membatasi entry kombinasi ke Tercepat, meminta durasi total seperti kartu transit, serta mengganti paragraf panjang dengan urutan visual. Ini menggantikan pemilihan tiga titik kuartil dan pembulatan per komponen pada ADR-011. Mesin transit, leg transit, penelitian, verifikasi laporan dan histori tetap berlaku.

## Perhitungan dan batas

Service membaca halte aktual dari alternatif baseline FASTEST. Maksimal 32 titik dievaluasi dengan dua pekerja; pekerjaan baru tidak dimulai setelah 45 detik sejak pencarian dimulai. Jika titik lebih banyak, sampel tersebar dipakai dan coverage sebagian dinyatakan. Ini bukan optimasi global seluruh halte jaringan.

Setiap prefix dirutekan ulang dengan maksimal tiga alternatif. Prefix yang tiba paling awal dipilih di antara hasil yang tersedia, bukan durasi kendaraan tersingkat. Timestamp intermediate stop tidak diinterpolasi. Kandidat yang bahkan dengan waktu jalan nol tidak mengalahkan baseline dipangkas. Model CAR harus memakai graf yang sama. Graf berbeda, angka tidak valid, atau model hilang menghasilkan null, bukan nol.

`perkiraan_tiba = akhir_prefix + pindah_300_detik + jemput_300_detik + durasi_jalan_model`

`durasi_total = perkiraan_tiba - keberangkatan_pencarian`

Total memasukkan tunggu awal. Urutan memakai detik sebelum pembulatan, dengan tiga hasil terbaik dikembalikan. Input jemput + perjalanan pengguna menggantikan jemput/model jalan; pindah tetap ditambahkan dan kartu diurutkan ulang. Input invalid menonaktifkan aktivasi. Estimasi hilang tidak diberi klaim tercepat.

## UI dan kontrak

Transum + ojol hanya dimount pada FASTEST, termasuk alternatif pribadi. Perubahan preference menutup panel dan membatalkan request client. Direct provider handoff ketika transit tidak tersedia tetap fallback terpisah.

Kartu mengutamakan durasi, perkiraan tiba/pembanding, ikon dua tahap, halte turun, tujuan akhir dan satu tindakan Mulai kombinasi. Asumsi, coverage, sumber dan penyedia ada di detail tertutup. Pemesanan tetap manual. Model CAR bukan ETA motor/pengemudi langsung, tarif, ketersediaan atau bukti keamanan akses jemput.

Field API lama tetap: baseline_arrival_at, candidates, pickup, transit_prefix, scope dan maximum_candidates=3. Metadata opsional baru menjelaskan departure_at, jumlah titik, search_complete, arrival/duration, durasi/jarak CAR, checksum dan asumsi. Tidak diperlukan migrasi, sumber data baru, penghapusan histori atau perubahan evaluasi penelitian.

## Validasi dan rilis

Fixture SIMULASI menguji titik tercepat di luar kuartil lama, tunggu awal, prefix pendek yang tiba terlambat, batas 32, graf berbeda, model hilang dan input manual. Browser nyata menguji empat preference, durasi UI/API, urutan, input invalid, layout, aktivasi prefix, refresh, penyelesaian dan clipboard.

VPS masih membutuhkan target/domain, build Linux, data/graf yang hak transfernya jelas dan acceptance target. Publik operasional tetap NO-GO sampai jadwal berlaku, sumber/freshness, GPS fisik, UAT dan kapasitas/admission dibuktikan. Batas kerja per request bukan bukti kapasitas publik atau ETA penyedia.
