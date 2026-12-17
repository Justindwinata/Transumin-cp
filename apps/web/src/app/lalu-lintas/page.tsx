import { connection } from 'next/server';
import { TrafficPanel } from './traffic-panel';
import { WeatherAlerts } from './weather-alerts';

export default async function TrafficPage() {
  await connection();
  return (
    <main style={{ maxWidth: '64rem', margin: '2rem auto', padding: '1rem' }}>
      <a href="/">Kembali ke perencana perjalanan</a>
      <h1>Perkiraan lalu lintas Jabodetabek</h1>
      <p>
        Periksa waktu perjalanan kendaraan pribadi berdasarkan kondisi lalu
        lintas yang diperhitungkan Google Routes.
      </p>
      <WeatherAlerts />
      <TrafficPanel
        browserKey={process.env.GOOGLE_PLACES_BROWSER_KEY?.trim() ?? ''}
      />
      <h2>Privasi dan penggunaan fitur</h2>
      <p>
        Google menerima kata kunci saat Anda mencari tempat dan kedua koordinat
        saat Anda meminta perkiraan lalu lintas. TRANSUM-IN tidak menyimpan
        hasil Google dari halaman ini sebagai riwayat perjalanan. Lihat{' '}
        <a href="https://policies.google.com/privacy">
          Kebijakan Privasi Google
        </a>{' '}
        dan{' '}
        <a href="https://cloud.google.com/maps-platform/terms">
          Ketentuan Google Maps Platform
        </a>
        .
      </p>
    </main>
  );
}
