'use client';

import { useRef, useState } from 'react';

export default function PassengerAssistant() {
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState<{ answer: string; method: string } | null>(
    null,
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);

  return (
    <main style={{ maxWidth: '42rem', margin: '2rem auto', padding: '1rem' }}>
      <a href="/">Kembali ke perencana perjalanan</a>
      <h1>Asisten TRANSUM-IN</h1>
      <p>
        Tanyakan cara mencari rute, membaca estimasi, melihat gangguan, atau
        mengirim laporan.
      </p>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (pending.current || !question.trim()) return;
          pending.current = true;
          setBusy(true);
          setError('');
          setReply(null);
          try {
            const response = await fetch('/api/passenger/copilot/help', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ question }),
              signal: AbortSignal.timeout(48_000),
            });
            if (!response.ok) throw new Error();
            const { data } = (await response.json()) as {
              data: { answer: string; method: string };
            };
            setReply(data);
          } catch {
            setError('Asisten belum dapat menjawab. Coba lagi.');
          } finally {
            pending.current = false;
            setBusy(false);
          }
        }}
      >
        <label htmlFor="help-question">Pertanyaan Anda</label>
        <p>
          <input
            id="help-question"
            value={question}
            maxLength={400}
            required
            onChange={(event) => setQuestion(event.target.value)}
          />
        </p>
        <button
          type="submit"
          className="primary-button"
          disabled={busy || !question.trim()}
        >
          {busy ? 'Menyiapkan jawaban…' : 'Tanya asisten'}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {reply && (
        <section aria-live="polite">
          <h2>
            {reply.method === 'LOCAL_MODEL'
              ? 'Panduan dipilih oleh AI lokal'
              : 'Panduan aplikasi'}
          </h2>
          <p>{reply.answer}</p>
        </section>
      )}
    </main>
  );
}
