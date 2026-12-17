# Paket migrasi demo Ubuntu 24.04 x86_64

Gunakan branch `main` dari [Transumin-cp](https://github.com/Justindwinata/Transumin-cp). Paket ini memakai Node/pnpm yang dipatok, PostgreSQL 17/PostGIS 3.6, systemd, dan Caddy dari [panduan deployment utama](VPS-FIRST-DEPLOY.md). Target 1 vCPU / RAM 2 GB / disk 40 GB adalah profil uji demo. Kapasitas saat web, API, proses review, dan database aktif bersamaan harus diukur di VPS.

## 1. Siapkan host dan build

Pasang Node sesuai `.node-version`, pnpm sesuai `package.json`, Caddy, dan PostgreSQL/PostGIS yang kompatibel. Untuk PostgreSQL dalam container gunakan Compose dan image PostGIS repo, dengan port database hanya di loopback. [Instalasi Docker Engine di Ubuntu](https://docs.docker.com/engine/install/ubuntu/).

Gunakan direktori rilis terpisah di `/srv/transum-in/releases/`, lalu jalankan:

```sh
git clone --branch main https://github.com/Justindwinata/Transumin-cp.git
cd Transumin-cp
git rev-parse HEAD
sh infra/deployment/build-vps.sh
```

Skrip menjalankan build berurutan dari root workspace. Jika memori saat build kurang, bangun di Linux x86_64 lain dengan versi runtime yang sama, atau gunakan swap bila tersedia dan ruang disk mencukupi. Catat ukuran disk dan penggunaan memori saat startup dan saat demo. Matikan Ollama, scheduler monitoring, dan pekerjaan batch yang tidak diperlukan selama demo.

## 2. Pindahkan data melalui saluran privat

Buat backup PostgreSQL berformat custom dengan `pg_dump -Fc` dari database demo yang benar. Pilih data yang boleh ditransfer dan pertahankan snapshot jaringan yang cocok dengan graf. Periksa arsip dengan `pg_restore --list`, catat SHA-256, simpan di luar checkout, dan kirim melalui SSH/SFTP. Restore ke database staging kosong menggunakan `pg_restore --exit-on-error --no-owner --no-privileges`. Pastikan PostgreSQL dan PostGIS kompatibel sebelum restore.

Setelah restore, periksa `pnpm db:status`, lalu jalankan migrasi yang tertunda dengan identitas migrasi. Terapkan grant sesuai [panduan deployment](VPS-FIRST-DEPLOY.md) dan SQL di `database/operations/` pada role penumpang dan review yang terpisah. Verifikasi snapshot tersedia. Buat akun admin demo melalui CLI provisioning offline yang dijelaskan di panduan utama.

Indeks pencarian tempat lokal berada di `.local/geocoder/`. Cocokkan file yang dipakai runtime dengan manifest yang sesuai di `data/manifests/` lalu salin file yang diizinkan ke path relatif yang sama di dalam rilis. Graf OTP, konfigurasi router, dan artefak data lain mengikuti manifest dan izin sumber masing-masing. Backup, graf, kredensial dan dataset privat disimpan di luar GitHub.

## 3. Sediakan router perjalanan

Unit OTP di repo menetapkan heap Java sampai 5 GiB dan batas proses 7 GiB. Untuk VPS 2 GB, gunakan endpoint OTP di mesin terpisah melalui jaringan privat dengan graf yang sama, lalu set `OTP_URL` yang sesuai di env API dan admin-review. Bila semua komponen harus berada di satu VPS, gunakan anggaran stack lengkap pada panduan utama sebagai titik awal dan ukur di target. Web yang dapat dibuka dan database yang sehat belum membuktikan rute transit bisa dihitung tanpa OTP.

## 4. Jalankan layanan melalui HTTPS

Salin template dari [vps-env](vps-env/) ke `/etc/transum-in/` sebagai `api.env`, `admin-review.env`, dan `web.env` milik root dengan mode 0600. Isi origin HTTPS yang persis sama dengan domain demo. Samakan snapshot dan token layanan di komponen yang memerlukannya, buat secret sesi baru, dan beri API serta admin-review URL database untuk role masing-masing. API provider eksternal hanya diisi jika aksesnya tersedia dan dibutuhkan.

Ikuti panduan utama untuk symlink `current`, akun layanan non-login, izin cache Next.js, dan pemasangan unit systemd. Pastikan binary Node benar-benar berada di path yang disebut unit. Pasang Caddyfile dengan `STAGING_DOMAIN` di environment Caddy. Arahkan DNS ke VPS, buka port HTTPS dan HTTP untuk penerbitan sertifikat, dan gunakan demo terbatas. Biarkan port API, web internal, database, dan OTP tetap privat.

## 5. Terima rilis setelah uji di VPS

Jalankan probe dengan `API_BASE_URL`, `WEB_BASE_URL`, dan `OTP_URL` sesuai [panduan health check](README.md). Periksa juga readiness admin-review pada port 3005 dan penggunaan RAM/disk selama uji. Dari ponsel dan desktop, cari tempat, hitung rute historis sesuai cakupan dataset, bandingkan preferensi, mulai perjalanan, periksa refresh dan Help, lalu uji laporan dengan akun demo. Sebagai admin demo, uji login, akses daftar laporan dan penolakan terhadap peran tanpa izin. Uji SSE melalui HTTPS, putuskan koneksi sekali, lalu verifikasi event diterima lagi setelah reconnect.

Simpan SHA rilis dan backup sebelum perubahan. Bila pemeriksaan gagal, arahkan `current` ke rilis sebelumnya hanya jika kompatibel dengan skema yang terpasang. Uji ulang health check dan alur demo setelah restart. Jadwal, estimasi, dan sumber aktual harus tetap diberi label sesuai buktinya.
