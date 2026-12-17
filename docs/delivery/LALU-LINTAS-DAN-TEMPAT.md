# Lalu lintas, tempat, dan peringatan cuaca

## Pencarian tempat

Opsi **Tempat** pada kotak **Dari** dan **Ke** mencari halte, stasiun, dan 80.974 tempat atau alamat dari arsip OpenStreetMap Java yang dipublikasikan Geofabrik pada 29 September 2026. Indeks mencakup simpul bernama dan area tertutup dalam batas persegi panjang operasional. Titik area memakai simpul batas yang benar-benar terpetakan. Cakupan bergantung pada kontribusi OpenStreetMap dan tidak mengikuti inventaris Google. [Lisensi dan atribusi OpenStreetMap](https://www.openstreetmap.org/copyright).

Arsip sumber dan SHA-256 tercatat dalam manifest spasial. Untuk mereproduksi indeks di VPS, siapkan arsip tersebut lalu jalankan `python scripts/data/build-jabodetabek-places.py` pada lingkungan Python dengan `osmium==4.4.0`. Runtime mencari `.local/geocoder/jabodetabek-places.json` dan mencocokkan SHA-256 di `data/manifests/JABODETABEK-PLACE-INDEX.json`. Salin keduanya bila indeks dibuat di host lain. Jika indeks lengkap tidak tersedia, perencana tetap dapat memakai indeks lokal awal dan tempat transit kanonis.

## Google Maps Platform

- Isi `GOOGLE_MAPS_API_KEY` pada server API. Aktifkan Routes API dan billing di Google Cloud. Kunci server dipakai oleh API untuk permintaan dengan `TRAFFIC_AWARE_OPTIMAL` dan tidak dikirim ke browser.
- Isi `GOOGLE_PLACES_BROWSER_KEY` pada proses web. Gunakan kunci browser yang dibatasi ke origin situs, dengan Maps JavaScript API dan Places UI Kit aktif.
- Setelah masuk dengan akun aplikasi, buka `/lalu-lintas`, pilih dua tempat dan tekan **Mulai periksa lalu lintas**. Permintaan diulang sekitar dua menit selama halaman terlihat. Estimasi tersedia di layar tersebut. Aplikasi tidak menyimpannya di database atau menggabungkannya dengan graf OpenTripPlanner. [Google Routes dan lalu lintas](https://developers.google.com/maps/documentation/routes/config_trade_offs) · [Google Places UI Kit](https://developers.google.com/maps/documentation/javascript/places-ui-kit/overview) · [Ketentuan konten dan atribusi](https://developers.google.com/maps/documentation/routes/policies).

## Cuaca dan gangguan

Halaman `/lalu-lintas` juga memuat feed peringatan terbuka BMKG untuk DKI Jakarta, Jawa Barat, dan Banten. Aplikasi memeriksa dokumen CAP resmi, rentang berlaku, dan waktu pembaruan. Utamakan kecamatan yang disebut pada rincian resmi. Feed cuaca tidak mengubah status rute. Gangguan transportasi memakai alur bukti yang diperiksa analyst dan disetujui admin sebelum memengaruhi rute atau pemberitahuan pengguna. [Data peringatan dini BMKG](https://www.bmkg.go.id/data/cap).

## Validasi lokal 17 Desember 2026 WIB

Pencarian menemukan Universitas Indonesia, SMA Negeri 1 Bogor dari masukan “SMAN 1 Bogor”, Summarecon Mall Bekasi, Bintaro Xchange dari masukan “Bintaro Jaya Xchange”, dan Alfamart. Uji Chrome pada 390 dan 1366 piksel memilih dua mal sebagai titik perjalanan dan menerima rute melalui API. SHA-256 indeks dan data pendukung cocok dengan manifest.

Feed BMKG merespons HTTP 200 dari pratinjau pada pemeriksaan langsung. Uji fixture juga memeriksa peringatan publik, kedaluwarsa, format tidak valid, tautan detail luar domain, dan penolakan feed basi. Google Routes serta klik pilihan tempat, estimasi, penyegaran berkala, dan tombol berhenti diuji dengan respons simulasi. Akses Google tanpa login ditolak dan akses dengan login saat kunci tidak terpasang menghasilkan HTTP 503.

Lulus 173 uji API dan 111 uji web, 68 uji integrasi PostgreSQL/PostGIS, lint, typecheck, validasi OpenAPI, dan build produksi. Uji ulang penumpang lulus untuk pencarian, empat preferensi perutean, aktivasi, pemuatan sesi, peringatan, dan tiga estimasi kombinasi. Satu percobaan sebelumnya menghasilkan HTTP 503 pada estimasi kombinasi, sedangkan uji ulang pada layanan yang sudah siap berhasil. Uji browser admin pada 390 dan 1280 piksel lulus untuk persetujuan laporan, pembatasan, pencabutan, kedaluwarsa, dan pemulihan rute. Uji backup dan restore berhasil di database terisolasi. Empat definisi CHECK berbeda dalam pengelompokan tanda kurung setelah restore dan tetap tercatat sebagai perbedaan teks.

## Aktivasi dan pengujian Google

Google Cloud memerlukan login pemilik proyek serta akun billing yang tertaut. Aktifkan Routes API, Maps JavaScript API dan Places UI Kit pada proyek yang dituju. Buat kunci Routes yang dibatasi ke Routes API dan IP keluar server. Buat kunci browser yang dibatasi ke Maps JavaScript API dan Places UI Kit serta referrer situs yang dipakai, misalnya `http://127.0.0.1:3004/*` untuk pengujian lokal. Simpan kedua kunci pada `.env` yang diabaikan Git. Terapkan kuota API sebelum uji dengan billing aktif. Anggaran billing berguna sebagai pemberitahuan dan kuota membatasi volume permintaan.

Setelah proses API dan web dimulai ulang, uji dua hasil tempat di halaman lalu lintas sampai pemilihan koordinat berhasil. Uji estimasi dengan akun penumpang dan admin, pembaruan berikutnya, penghentian, serta akses tanpa login. Gunakan tempat umum untuk pengujian. ETA Google pada layar ini berlaku untuk perjalanan kendaraan pribadi. Status kedatangan kendaraan umum memerlukan pembaruan dari sumber operator.
