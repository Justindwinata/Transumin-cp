# Asisten penumpang lokal

Asisten menerima pertanyaan berbahasa Indonesia di `/asisten`. Qwen3 4B melalui Ollama memilih topik dari lima panduan aplikasi. API menampilkan panduan yang sudah ditulis dan memeriksa keluaran model terhadap daftar topik yang diizinkan. Formulir bantuan tidak menulis percakapan ke database. Copilot perjalanan dengan bukti dan audit tetap memakai kontraknya sendiri.

Untuk instalasi setempat, jalankan Ollama pada `127.0.0.1:11434` dan muat `qwen3:4b-instruct`. Set `LLM_PROVIDER=ollama` dan `OLLAMA_MODEL=qwen3:4b-instruct` pada proses API. Model yang terpasang berukuran sekitar 2,5 GB. Server menjalankan satu klasifikasi pada satu waktu. Saat model sibuk, berhenti, atau melewati batas waktu, asisten memakai panduan berbasis kata kunci dan menampilkan sumber jawabannya.

Untuk evaluasi capstone, bandingkan pemilihan topik model dan kata kunci pada daftar pertanyaan Indonesia yang sama. Ukur ketepatan topik, pertanyaan yang ditolak atau dialihkan, dan latensi awal serta setelah model termuat. Uji pertanyaan ambigu dan pertanyaan di luar fitur aplikasi. Gunakan hasil pengukuran yang benar-benar dijalankan.
