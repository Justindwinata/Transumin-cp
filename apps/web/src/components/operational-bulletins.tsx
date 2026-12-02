'use client';
import { useEffect, useState } from 'react';
type Bulletin = {
  id: string;
  target_name?: string | null;
  title: string;
  public_message: string;
  location_name: string;
  source_key: string;
  source_url: string;
  published_until: string;
  observed_at: string;
};
export function OperationalBulletins() {
  const [rows, setRows] = useState<Bulletin[]>([]),
    [failed, setFailed] = useState(false),
    [now, setNow] = useState(Date.now());
  useEffect(() => {
    let live = true;
    const controller = new AbortController();
    const load = async () => {
      if (live) setNow(Date.now());
      try {
        const r = await fetch('/api/passenger/monitoring-bulletins', {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!r.ok) throw new Error('unavailable');
        const p = await r.json();
        if (live) {
          setRows(p.data);
          setFailed(false);
        }
      } catch {
        if (live) setFailed(true);
      }
    };
    void load();
    const t = setInterval(() => void load(), 15000);
    return () => {
      live = false;
      controller.abort();
      clearInterval(t);
    };
  }, []);
  const fresh = rows.filter((r) => Date.parse(r.published_until) > now);
  if (!fresh.length && !failed) return null;
  return (
    <section
      className="public-bulletins"
      aria-label="Informasi jalan terverifikasi"
    >
      {fresh.slice(0, 3).map((r) => (
        <div key={r.id} role="status">
          <strong>
            {r.target_name ? `Layanan terganggu · ${r.target_name}` : r.title}
          </strong>
          <p>{r.public_message}</p>
        </div>
      ))}
      <details>
        <summary>
          {failed
            ? 'Informasi jalan belum dapat diperbarui'
            : fresh.length + ' informasi jalan dari admin'}
        </summary>
        {fresh.map((r) => (
          <article key={r.id}>
            <strong>{r.title}</strong>
            <p>{r.public_message}</p>
            <span>{r.location_name}</span>
            <p>
              <a href={r.source_url} rel="noreferrer" target="_blank">
                {r.source_key === 'PETABENCANA'
                  ? 'PetaBencana'
                  : r.source_key === 'PANTAU_BANJIR_JAKARTA'
                    ? 'Pantau Banjir Jakarta'
                    : r.source_key}
              </a>{' '}
              · Berlaku sampai{' '}
              {new Intl.DateTimeFormat('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
                timeZone: 'Asia/Jakarta',
              }).format(new Date(r.published_until))}{' '}
              WIB
            </p>
          </article>
        ))}
        {failed && (
          <p role="status">
            Pembaruan terputus. Informasi yang kedaluwarsa disembunyikan.
          </p>
        )}
      </details>
    </section>
  );
}
