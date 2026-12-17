import { Injectable } from '@nestjs/common';

const topics = {
  gps: 'Ketuk ikon GPS dan izinkan akses lokasi. Tunggu di area terbuka. Selama posisi belum cukup akurat, ikuti langkah perjalanan secara manual.',
  tahap:
    'Di Perjalanan Aktif, gulir ke tahap sekarang dan tandai tahap selesai setelah benar-benar tiba. Untuk angkutan umum, ikuti konfirmasi naik atau turun yang ditampilkan.',
  rute: 'Buka Rencanakan, pilih tempat atau titik peta untuk kolom Dari dan Ke, lalu pilih waktu berangkat dan tekan Cari Perjalanan.',
  perkiraan:
    'Periksa label sumber pada hasil perjalanan. Jadwal resmi mengikuti GTFS. Perkiraan jalan dari Google tersedia di halaman Lalu lintas dan cuaca jika integrasi aktif.',
  gangguan:
    'Pilih Gangguan saat perjalanan aktif untuk melihat peringatan yang terkait. Halaman Lalu lintas dan cuaca menampilkan peringatan dini BMKG.',
  laporan:
    'Buka perjalanan aktif dan gunakan formulir laporan gangguan. Admin memeriksa bukti sebelum memberlakukan pembatasan layanan.',
  pemulihan:
    'Buka peringatan pada perjalanan aktif untuk memeriksa opsi rute pengganti. Tinjau perubahan tahap sebelum memilih opsi baru.',
};
type Topic = keyof typeof topics;
const rules: [Topic, RegExp][] = [
  ['gps', /\bgps\b|lokasi.*akurat/i],
  ['tahap', /tahap.*selesai|menandai tahap/i],
  ['perkiraan', /eta|estimasi|jadwal|lalu lintas|real.time/i],
  ['laporan', /lapor|aduan|keluhan/i],
  ['pemulihan', /ganti rute|rute pengganti|alternatif|pemulihan/i],
  ['gangguan', /gangguan|banjir|cuaca|peringatan/i],
  ['rute', /rute|tempat|tujuan|berangkat|perjalanan|halte/i],
];

@Injectable()
export class PassengerHelp {
  private busy = false;

  async answer(question: string) {
    const fallback = rules.find(([, match]) => match.test(question))?.[0];
    const selected = await this.classify(question);
    const topic = selected ?? fallback;
    return {
      answer: topic
        ? topics[topic]
        : 'Saya bisa membantu mencari rute, memahami estimasi, melihat gangguan, mengirim laporan, atau mencari rute pengganti.',
      topic: topic ?? null,
      method: selected ? 'LOCAL_MODEL' : 'GUIDE',
    };
  }

  private async classify(question: string): Promise<Topic | undefined> {
    if (process.env.LLM_PROVIDER !== 'ollama' || this.busy) return;
    this.busy = true;
    try {
      const response = await fetch('http://127.0.0.1:11434/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(45_000),
        body: JSON.stringify({
          model: process.env.OLLAMA_MODEL?.trim() || 'qwen3:4b-instruct',
          stream: false,
          think: false,
          keep_alive: '3m',
          options: { temperature: 0, num_ctx: 2048, num_predict: 36 },
          format: {
            type: 'object',
            required: ['topic'],
            properties: {
              topic: { type: 'string', enum: [...Object.keys(topics), 'lain'] },
            },
            additionalProperties: false,
          },
          messages: [
            {
              role: 'system',
              content:
                'Klasifikasikan pertanyaan tentang aplikasi transportasi ke satu topik: rute (cara mencari, memilih tujuan atau memulai pencarian), perkiraan (ETA, jadwal, dan lalu lintas), gangguan (peringatan dan cuaca), laporan (cara melapor), pemulihan (rute pengganti saat perjalanan terganggu), gps (lokasi perangkat dan akurasinya), tahap (menandai tahap selesai), atau lain. Contoh: “GPS saya meleset” → gps. “Saya sudah tiba di akhir tahap, bagaimana menandainya?” → tahap. “Saya perlu rute pengganti” → pemulihan. “Di mana peringatan perjalanan?” → gangguan. “Bagaimana melaporkan masalah?” → laporan. Keluarkan objek JSON berisi topic saja.',
            },
            { role: 'user', content: question },
          ],
        }),
      });
      if (!response.ok) return;
      const result = (await response.json()) as {
        message?: { content?: string };
      };
      const { topic } = JSON.parse(result.message?.content ?? '') as {
        topic?: unknown;
      };
      return typeof topic === 'string' && Object.hasOwn(topics, topic)
        ? (topic as Topic)
        : undefined;
    } catch {
      return;
    } finally {
      this.busy = false;
    }
  }
}
