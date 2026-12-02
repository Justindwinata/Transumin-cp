# ADR-013 — Pemantauan gangguan, Analyst dan Admin

Tanggal 1 Desember 2026. Instruksi terbaru Product Owner mengganti alur operasional berbasis skenario dengan pemantauan bukti aktual dan dua profil operator. Cakupan FR-003/FR-004/FR-007/FR-011/FR-014 serta fondasi live operational data. Tidak mengubah algoritma transit, histori perjalanan atau metodologi/hasil penelitian milik mahasiswa A.

## Keputusan

`/ops/network` menjadi console Analyst: satu peta, tombol Jalankan analisis, antrean notifikasi temuan dan status sumber. `/ops/admin` menjadi pemeriksaan hasil Analyst dengan tautan laporan penumpang. `/operator-recovery`, `/ops/scenarios` dan `/ops/experiments` mengarah ke alur operasional. Kode penelitian disimpan terpisah di `/ops/research/*`; data dan hasil lama tidak dihapus atau dinamai ulang menjadi observasi nyata.

Profil operator hanya Admin dan Analyst. Kode otorisasi server lama `RESEARCHER_OPERATOR` dipertahankan sebagai alias kompatibilitas Analyst; `ADMIN` tetap Admin. Tidak mengubah skema autentikasi, menghapus akun lama atau membagikan satu password untuk dua petugas. Peran PASSENGER yang sudah ada bukan profil operator. Akun SAMPLE hanya untuk pengujian lokal terisolasi.

Pemindaian manual dan scheduler pada proses review terpisah memakai advisory transaction lock lintas proses serta cooldown 30 detik. Scheduler default nonaktif; konfigurasi eksplisit mengaktifkan interval 60–900 detik (default 120), bukan jaminan realtime. UI refresh 15 detik. API sumber dibatasi timeout 12 detik, redirect ditolak dan body maksimum 2 MB. Koordinat difilter ke koridor Jabodetabek 105.95–107.50 BT dan 5.80–6.95 LS; bounding box bukan batas administratif presisi atau bukti cakupan seluruh jalan. Freshness maksimum satu jam dari waktu laporan sumber, bukan dari waktu fetch. Waze memakai TTL tambahan maksimum 15 menit sejak fetch yang pertama disimpan; duplikat tidak memperpanjangnya.

Temuan baru -> diperiksa Analyst -> SUBMITTED -> diperiksa Admin berbeda -> PUBLISHED. Dismiss, reject, revoke dan expiry merupakan kondisi eksplisit; revision menolak keputusan dari tampilan lama. Bukti kedaluwarsa tidak dapat diajukan/diterbitkan. Masa tayang 5–60 menit tidak boleh melebihi expiry sumber. Semua keputusan masuk jurnal append-only. Bukti tidak diumumkan sebagai layanan ditutup. Halte dalam 250 m hanyalah konteks spasial, maksimum delapan nama; tidak ada jumlah kendaraan, tingkat kepercayaan atau waktu mulai kemacetan rekaan.

Hanya bulletin PUBLISHED yang masih berlaku dapat dibaca penumpang. Proyeksi publik mengecualikan bukti mentah, aktor dan catatan internal. Peringatan jalan muncul sebelum perjalanan melalui komponen ringkas di aplikasi penumpang. Ini bukan pengganti pembatasan entitas layanan yang memiliki bukti lapangan terpisah di alur laporan penumpang.

## Akses sumber dan batas klaim

PetaBencana: endpoint terdokumentasi `https://api.petabencana.id/reports?geoformat=geojson&timeperiod=3600`, memakai User-Agent. Laporan urun daya tetap berstatus observasi sumber; penyedia yang dikenal tidak membuat setiap laporan otomatis benar. Parser GeoJSON memvalidasi tipe, koordinat dan timestamp. Hasil kosong bukan bukti aman.

Waze: adapter alerts/jams tersedia hanya untuk URL HTTPS partner resmi yang dikonfigurasi server dan `WAZE_PARTNER_USAGE_APPROVED=true`. URL token tidak pernah dikirim ke browser atau log. Akses/feed/perjanjian belum tersedia pada instalasi lokal; end-to-end Waze BLOCKED. Jam publikasi sumber bukan waktu pasti mulai kejadian. Kemacetan tidak dianggap kecelakaan/banjir berdasarkan kecepatan saja.

Google Maps: tidak di-scrape. Routes traffic-aware memberikan durasi/kondisi sepanjang rute, bukan feed penyebab seluruh kejadian Jabodetabek. API, billing, penggunaan/pemetaan yang sesuai terms dan cakupan koridor belum tersedia, sehingga UI menandai akses belum tersedia. Feed berita resmi berizin belum didaftarkan; tidak memakai endpoint privat atau mengarang berita.

Referensi primer: https://docs.petabencana.id/routes/laporan-urun-daya ; https://support.google.com/waze/partners/answer/13458165?hl=en ; https://developers.google.com/maps/documentation/routes/traffic-opt . Sumber diperiksa 1 Desember 2026.

## Dampak database dan deployment

Migrasi tambahan `202612010001_operator_monitoring`: tabel scan, temuan PostGIS dan jurnal review pada schema report. Tidak memodifikasi/menghapus data lama. Down hanya ketika tidak ada temuan; data review yang sudah tercatat memakai forward recovery. Runtime review mendapat SELECT/INSERT/UPDATE pada scan/temuan dan SELECT/INSERT jurnal; tanpa DELETE atau hak DDL. Proses penumpang tidak diberi hak tulis baru. Proxy ops meneruskan endpoint monitoring ke proses review, dengan cookie sesi dan Origin yang sama seperti admin reports. Publication memakai otorisasi server, bukan role dari browser.

Aktifkan scheduler hanya pada satu tipe proses review di VPS; lock database tetap mencegah overlap antar instance. Proses harus hidup agar scheduler berjalan. Outage sumber dicatat per sumber; bukti lama tidak diperpanjang. Fresh database serta current scratch upgrade, kontrol akses, PostGIS, expiry, UI browser dan regresi admin harus diperiksa sebelum GO lokal. Jadwal terkini, akses sumber tambahan, UAT, geometri administratif dan kapasitas tetap gate publik terpisah.
