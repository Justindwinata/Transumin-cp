'use client';

import { useState } from 'react';
import Image from 'next/image';
import {
  EXTERNAL_PROVIDERS,
  handoffDestinationText,
  handoffPickupText,
  type HandoffDestination,
} from '../lib/external-handoff';
import type { DeviceLocation } from '../lib/use-device-location';

export function ExternalHandoff({
  destination,
  device,
  pickupOverride,
  expanded = false,
}: {
  destination: HandoffDestination;
  device: DeviceLocation;
  pickupOverride?: HandoffDestination;
  expanded?: boolean;
}) {
  const [message, setMessage] = useState('');
  const [manualText, setManualText] = useState('');
  const pickupText = () =>
    pickupOverride
      ? `Titik jemput pilihan: ${pickupOverride.name} (${pickupOverride.latitude}, ${pickupOverride.longitude}). Konfirmasikan akses jemput di aplikasi penyedia.`
      : handoffPickupText(device.position, device.state);
  const pickup = pickupText();
  async function copy(kind: 'destination' | 'pickup' | 'trip') {
    // Recheck at the click: a fix may have expired since the last render.
    const currentPickup = pickupText();
    if (kind === 'pickup' && !currentPickup) {
      setMessage(
        'Lokasi belum cukup akurat atau sudah kedaluwarsa. Tentukan titik jemput secara manual.',
      );
      return;
    }
    const target = handoffDestinationText(destination);
    const text =
      kind === 'destination'
        ? target
        : kind === 'pickup'
          ? currentPickup!
          : `${currentPickup ?? 'Titik jemput belum tersedia; tentukan secara manual di aplikasi penyedia.'}\n${target}`;
    try {
      if (!navigator.clipboard?.writeText)
        throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(text);
      setManualText('');
      setMessage(
        `Disalin: ${kind === 'destination' ? destination.name : 'detail perjalanan'}. Tempelkan di aplikasi penyedia.`,
      );
    } catch {
      setManualText(text);
      setMessage(
        'Penyalinan diblokir perangkat. Pilih dan salin detail berikut secara manual.',
      );
    }
  }
  return (
    <section
      className="external-handoff"
      aria-label="Lanjutkan dengan layanan lain"
    >
      <details className="handoff-options" open={expanded}>
        <summary>Pilih kendaraan lain</summary>
        <p>
          Tujuan:{' '}
          {destination.name === 'Tujuan'
            ? 'Titik tujuan di peta'
            : destination.name}
        </p>
        <p className="fine-print" data-pickup-ready={pickup ? 'true' : 'false'}>
          {pickup
            ? 'Periksa titik jemput sebelum memesan.'
            : 'Tentukan titik jemput di aplikasi penyedia.'}
        </p>
        <div className="text-button-row">
          {EXTERNAL_PROVIDERS.map((provider) => (
            <a
              key={provider.name}
              className="external-handoff-link"
              href={provider.href}
              target="_blank"
              rel="noopener noreferrer"
              data-handoff={provider.name.toLowerCase()}
              aria-label={`Lanjutkan dengan ${provider.name} (situs resmi, tab baru)`}
              title={`Buka ${provider.name}`}
            >
              <Image
                src={`/providers/${provider.name === 'Gojek' ? 'gojek.svg' : provider.name === 'Grab' ? 'grab.png' : 'bluebird.png'}`}
                width={100}
                height={40}
                alt={provider.name}
                unoptimized
              />
            </a>
          ))}
        </div>
        <details className="handoff-copy-details">
          <summary>Salin lokasi untuk pemesanan</summary>
          <div className="text-button-row">
            <button
              type="button"
              className="text-button"
              onClick={() => void copy('destination')}
            >
              Salin tujuan
            </button>
            <button
              type="button"
              className="text-button"
              disabled={!pickup}
              onClick={() => void copy('pickup')}
            >
              Salin titik jemput
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => void copy('trip')}
            >
              Salin perjalanan
            </button>
          </div>
        </details>
        <p className="fine-print">
          Tarif dan pemesanan di aplikasi penyedia. Lokasi tidak dikirim
          otomatis.
        </p>
      </details>
      <p className="fine-print" role="status">
        {message}
      </p>
      {manualText && (
        <label>
          Detail untuk disalin manual
          <textarea
            readOnly
            value={manualText}
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}
    </section>
  );
}
