# ADR-015 — Batas kemampuan sumber eksternal

Tanggal: 2026-12-02

Sistem memisahkan feed kejadian operasional, katalog dataset, mesin rute, jadwal transit, dan berita sekunder. Google Maps Platform menyediakan Routes API dan API peta, tetapi dokumentasi resminya tidak menjadikan Routes API sebagai feed resmi kecelakaan atau penutupan jalan; key, billing, pembatasan aplikasi, dan persetujuan penggunaan tetap wajib. Karena itu Google dicatat sebagai `ACCESS_REQUIRED`/`CONFIGURED_NOT_SCANNED` sampai adapter provider dan kredensial resmi tersedia.

Endpoint CKAN BNPB `https://data.bnpb.go.id/api/3/action/package_search` berhasil dihubungkan sebagai `BNPB_CKAN`. Ia hanya mengembalikan metadata katalog dan provenance. Dataset hasil pencarian bisa bersifat historis, statis, atau bersumber dari daerah lain, sehingga tidak boleh langsung menjadi temuan gangguan Jabodetabek.

Repositori `rizki4106/cnnindonesia-news-api` menyebut dirinya _unofficial_. Sistem mencatatnya sebagai sumber sekunder tidak terverifikasi dan tidak menerbitkan pembatasan otomatis dari sana. Berita resmi hanya boleh masuk melalui adapter dengan URL, izin otomatisasi, timestamp publikasi, dan proses pemeriksaan analyst.

TransJakarta memiliki static GTFS publik; GTFS statis hanya menyediakan jaringan dan jadwal. Status gangguan real-time untuk TransJakarta, Mikrotrans, KAI Commuter, MRT Jakarta, LRT Jakarta, dan LRT Jabodebek memerlukan feed operator resmi/partner. Tanpa kontrak atau endpoint yang dapat diverifikasi, sistem menampilkan `ACCESS_REQUIRED`, bukan menebak layanan aktif atau berhenti.

Kecelakaan, penutupan jalan, dan gangguan platform hanya dapat diterbitkan setelah ada observasi sumber dengan timestamp segar atau laporan operator/penumpang yang telah diverifikasi berjenjang. Ketiadaan temuan dari satu sumber tidak berarti jalan aman.
