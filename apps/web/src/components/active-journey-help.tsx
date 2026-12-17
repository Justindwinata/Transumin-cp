'use client';

import { ArrowRightIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useId, useRef, useState, type RefObject } from 'react';

const questions = [
  'Apa yang harus saya lakukan jika GPS tidak akurat?',
  'Bagaimana cara menandai tahap yang sudah selesai?',
  'Bagaimana cara mencari rute pengganti?',
  'Di mana saya bisa melihat peringatan perjalanan?',
  'Bagaimana cara melaporkan masalah?',
];

export function ActiveJourneyHelp({
  dialog,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
}) {
  const title = useId();
  const pending = useRef<AbortController | null>(null);
  const [selected, setSelected] = useState('');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => () => pending.current?.abort(), []);

  async function ask(question: string) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setSelected(question);
    setAnswer('');
    setError(false);
    try {
      const response = await fetch('/api/passenger/copilot/help', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question }),
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(48_000),
        ]),
      });
      if (!response.ok) throw new Error();
      const { data } = (await response.json()) as { data: { answer: string } };
      if (!controller.signal.aborted) setAnswer(data.answer);
    } catch {
      if (!controller.signal.aborted) setError(true);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="active-journey-help"
      aria-labelledby={title}
      onClose={() => {
        pending.current?.abort();
        setSelected('');
        setAnswer('');
        setError(false);
      }}
    >
      <header>
        <h2 id={title}>Bantuan perjalanan</h2>
        <button
          type="button"
          className="help-close"
          aria-label="Tutup bantuan"
          onClick={() => dialog.current?.close()}
        >
          <XIcon size={20} aria-hidden="true" />
        </button>
      </header>
      <ul>
        {questions.map((question) => (
          <li key={question}>
            <button
              type="button"
              aria-pressed={selected === question}
              onClick={() => void ask(question)}
            >
              <span>{question}</span>
              <ArrowRightIcon size={17} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      {selected && (
        <div className="help-answer" role="status">
          {error
            ? 'Bantuan belum bisa dimuat. Ketuk pertanyaan untuk mencoba lagi.'
            : answer || 'Menyiapkan panduan…'}
        </div>
      )}
    </dialog>
  );
}
