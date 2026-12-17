'use client';

import { useEffect, useState } from 'react';

type Feed = {
  updated_at: string;
  alerts: {
    headline: string;
    url: string;
    effective: string;
    expires: string;
  }[];
};
const dateTime = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  dateStyle: 'short',
  timeStyle: 'short',
});

export function WeatherAlerts() {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const response = await fetch('/api/passenger/weather-alerts', {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!response.ok) throw new Error();
        const { data } = (await response.json()) as { data: Feed };
        if (!controller.signal.aborted) {
          setFeed(data);
          setFailed(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setFeed(null);
          setFailed(true);
        }
      }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), 120_000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, []);
  return (
    <section aria-labelledby="bmkg-heading">
      <h2 id="bmkg-heading">Peringatan dini cuaca BMKG</h2>
      <p>
        Cakupan DKI Jakarta, Jawa Barat, dan Banten. Buka peringatan untuk
        memeriksa kecamatan yang disebutkan.
      </p>
      {failed ? (
        <p role="status">Feed BMKG belum dapat diperiksa.</p>
      ) : feed ? (
        <div role="status">
          <p>
            Daftar diperbarui {dateTime.format(new Date(feed.updated_at))} WIB.
          </p>
          {feed.alerts.length ? (
            <ul>
              {feed.alerts.map((alert) => (
                <li key={`${alert.url}-${alert.effective}`}>
                  <a href={alert.url} target="_blank" rel="noreferrer">
                    {alert.headline}
                  </a>
                  {' · '}
                  {dateTime.format(new Date(alert.effective))} sampai{' '}
                  {dateTime.format(new Date(alert.expires))} WIB
                </li>
              ))}
            </ul>
          ) : (
            <p>
              Feed BMKG tidak memuat peringatan aktif untuk ketiga provinsi pada
              pemeriksaan ini.
            </p>
          )}
        </div>
      ) : (
        <p role="status">Memeriksa daftar BMKG…</p>
      )}
      <a href="https://www.bmkg.go.id/peringatan-dini/curah-hujan/nowcasting">
        Sumber BMKG
      </a>
    </section>
  );
}
