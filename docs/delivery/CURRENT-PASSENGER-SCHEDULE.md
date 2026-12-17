# Jadwal penumpang dari GTFS resmi

Profil ini menghitung perjalanan jalan kaki, TransJakarta, dan Mikrotrans dari kalender GTFS resmi. Perkiraan waktu perjalanan tetap berjenis `SCHEDULED` untuk angkutan umum dan `ESTIMATED` untuk sambungan jalan. Profil riset Oktober tetap dapat dijalankan dengan konfigurasi bawaan. [Sumber dan lisensi GTFS PT Transportasi Jakarta](https://ppid.transjakarta.co.id/informasi/berkala).

## Menyiapkan versi jadwal

Jalankan dari akar repositori. Gunakan database uji dan direktori yang terpisah dari graf aktif. Isi `START` dan `END` dengan tanggal WIB inklusif dengan rentang maksimal 31 hari. Tanggal dari hari sebelumnya dapat disertakan untuk layanan yang melewati tengah malam.

```sh
PROFILE=data/processed/routing/current-bus
START=2026-12-16
END=2027-01-15
mkdir -p "$PROFILE"

pnpm --filter @transum-in/api data:transjakarta:fetch "$(pwd)/$PROFILE/source.json"
pnpm --filter @transum-in/api exec tsx src/routing-data/otp-input.cli.ts \
  prepare-current "$(pwd)/$PROFILE/source.json" "$(pwd)/$PROFILE/graph" "$START" "$END"
```

Gunakan OpenTripPlanner 2.10.0 dengan `--build --save "$PROFILE/graph"`. Jalankan perintah berikut setelah log pembangunan mengonfirmasi bahwa `graph.obj` selesai ditulis. Manifest runtime mengikat versi input ke berkas graf yang berhasil dibangun.

```sh
node --input-type=module - "$PROFILE" <<'JS'
import { createHash } from 'node:crypto';
import { createReadStream, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const dir = join(process.argv[2], 'graph');
async function checksum(name) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(join(dir, name))) hash.update(chunk);
  return hash.digest('hex');
}
const metadata = {
  otp: { version: '2.10.0' },
  graph: { sha256: await checksum('graph.obj') },
  routerInputSha256: await checksum('router-input.json'),
};
writeFileSync(join(dir, 'runtime.json'), JSON.stringify(metadata, null, 2) + '\n', { flag: 'wx' });
JS
```

Gunakan `TRANSJAKARTA_DATASET_MANIFEST="$PROFILE/source.json"` saat menjalankan `data:transjakarta:ingest` dan `data:transjakarta:verify` dengan konfigurasi database uji. Impor juga meregistrasikan referensi halte dan rute resmi. Buat manifest jaringan berdasarkan `data/manifests/PHASE-2-BASE-NETWORK-SNAPSHOT.json` dengan `transit_snapshot.dataset_version_id` dari manifest sumber, `transit_snapshot.manifest` mengarah ke manifest sumber, `state_cutoff_at` sesuai waktu pengambilan, serta `network_snapshot_id` dan `content_hash` diset ke `null` saat pertama diproses. Pertahankan versi OSM yang juga digunakan saat membangun graf. Jalankan `data:twin:snapshot` dengan `NETWORK_BUILD_MANIFEST` mengarah ke manifest jaringan baru dan simpan ID yang dikembalikan.

Jalankan OTP dengan `--load --serve --bindAddress 127.0.0.1` dan direktori graf tersebut. Set `OTP_URL`, `OTP_ROUTER_INPUT_MANIFEST` ke `graph/router-input.json`, serta `OTP_ROUTER_RUNTIME_MANIFEST` ke `graph/runtime.json` pada proses API. Arahkan web ke API yang sama melalui `PASSENGER_API_BASE_URL` dan isi `PASSENGER_NETWORK_SNAPSHOT_ID` dengan ID jaringan baru. Sebelum mengalihkan instalasi aktif, periksa kecocokan identitas pembatasan yang masih berlaku untuk versi dataset baru. Pembatasan lama memakai identitas kanonis versi sebelumnya.

Pada pratinjau lokal, set `AUTH_ORIGIN` ke asal web. Web memakai `OPS_API_BASE_URL` untuk autentikasi dan `ADMIN_REVIEW_API_BASE_URL` untuk pemeriksaan laporan dan gangguan. Gunakan proses admin yang terpisah dengan hak database sesuai dokumen deployment untuk instalasi VPS.

## Data kedatangan real-time

Aplikasi TJ resmi menyediakan informasi armada dan kedatangan kepada penumpang. Izin penggunaan ulang arsip GTFS statis diterbitkan di PPID. Akses ke data kedatangan untuk integrasi pihak ketiga perlu dikonfirmasi kepada operator, termasuk format, identitas rute dan perjalanan, cakupan moda, serta latensi pembaruan. Penanda `SCHEDULED` tetap berlaku pada profil ini. [Informasi resmi aplikasi TJ](https://transjakarta.co.id/berita/transjakarta-hadirkan-companion-mode-di-aplikasi-tj-transjakarta-teman-digital-baru-untuk-perjalanan-lebih-seru).

## Bukti pengujian lokal 17 Desember 2026 WIB

- Arsip resmi mengembalikan HTTP 200. SHA-256 `6f0c4f9161f3e930efe72d0cefc205dcbcb5fd74d9b8f013a3343d23131fc297`. Impor mencatat 241 rute dan 694 perjalanan GTFS, 0 rekaman ditolak, dan validasi internal `WARNING`. Uji impor ulang mengembalikan `ALREADY_IMPORTED`.
- Graf jadwal melayani tanggal 16 Desember 2026 sampai 15 Januari 2027 WIB. Pengujian melalui web lokal berhasil untuk Koridor 1 TransJakarta dan Mikrotrans JAK.31 pada 17 Desember. Empat preferensi pencarian lulus pada koridor uji dan mengembalikan `SCHEDULED`. Aktivasi sesi, pemuatan kembali, pencarian halte, dan endpoint peringatan serta buletin berhasil. Tiga opsi perjalanan kombinasi menghasilkan estimasi dengan penjumlahan komponen waktu yang sesuai. Tanggal di luar rentang menghasilkan `INVALID_TIME`. Snapshot jaringan versi lama ditolak dengan `DATASET_NOT_READY`.
- Chrome menampilkan tanggal WIB saat ini, atribusi GTFS, dan keterangan ketersediaan ETA. Uji API dan web masing-masing lulus 171 dan 111. Integrasi PostgreSQL/PostGIS lulus 68 dari 68 pada 14 berkas, termasuk verifikasi role analyst dan admin serta publikasi dan kedaluwarsa notifikasi simulasi.
- Uji browser admin pada lebar 390 dan 1280 piksel lulus dengan akun dan laporan uji. Pembatasan memicu peringatan dan mengubah rute penumpang. Pencabutan dan kedaluwarsa memulihkan opsi rute. Uji browser tersebut memakai profil historis dengan fixture yang sudah ditetapkan. Pratinjau jadwal baru diuji terpisah untuk login, dashboard kedua peran, dan hak akses antrean laporan.
- Pemindaian aktual mengonfirmasi Pantau Banjir Jakarta dan PetaBencana terhubung. BNPB merespons sebagai katalog. Integrasi untuk status layanan operator dan Google Routes masih memerlukan akses.
- Database salinan lokal mempunyai schema `auth` lama yang bertabrakan dengan migrasi. Schema lama di salinan diberi nama `preview_legacy_auth`, lalu migrator menerapkan tujuh migrasi. Instalasi lama dan riwayat pembatasannya tidak dialihkan. Sebelum aktivasi di VPS, uji dengan schema produksi dan verifikasi kembali pemetaan gangguan yang masih aktif.
