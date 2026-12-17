'use client';

import {
  CrosshairIcon,
  QuestionIcon,
  PauseIcon,
  PlayIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { useRef } from 'react';
import { ActiveJourneyHelp } from './active-journey-help';
import type { Guidance } from '../lib/navigation';
import { formatDistance } from '../lib/passenger';

type Props = Readonly<{
  guidance: Guidance;
  paused: boolean;
  direction?: string;
  locationReady: boolean;
  onPause: () => void;
  onLocate: () => void;
  onReport: () => void;
  maneuverIndex?: number;
  maneuverTotal?: number;
  onNextManeuver?: () => void;
}>;

/** Only supplied routing instructions are displayed; no inferred street turns. */
export function NavigationHud({
  guidance,
  paused,
  direction,
  locationReady,
  onPause,
  onLocate,
  onReport,
  maneuverIndex = 0,
  maneuverTotal = 0,
  onNextManeuver,
}: Props) {
  const help = useRef<HTMLDialogElement>(null);
  const tracking = guidance.progressStatus === 'TRACKING' && !paused;
  return (
    <section className="navigation-hud" aria-label="Panduan pada peta">
      <div className="navigation-hud-instruction" aria-live="polite">
        <span className="navigation-hud-label">
          {paused ? 'Panduan dijeda' : 'Tahap sekarang'}
        </span>
        <strong>
          {direction && (
            <span className="navigation-turn-symbol" aria-hidden="true">
              {(
                {
                  LEFT: '↰',
                  RIGHT: '↱',
                  SLIGHTLY_LEFT: '↖',
                  SLIGHTLY_RIGHT: '↗',
                  CONTINUE: '↑',
                  DEPART: '↑',
                  HARD_LEFT: '↰',
                  HARD_RIGHT: '↱',
                  UTURN_LEFT: '↶',
                  UTURN_RIGHT: '↷',
                } as Record<string, string>
              )[direction] ?? ''}
            </span>
          )}
          <span>{guidance.destination || guidance.title}</span>
        </strong>
        {guidance.destination && guidance.title !== guidance.destination && (
          <span data-navigation-instruction>{guidance.title}</span>
        )}
        {guidance.nextInstruction && guidance.nextDistanceMeters !== null && (
          <p>
            {tracking ? 'Sekitar' : 'Dari awal tahap, sekitar'}{' '}
            {formatDistance(guidance.nextDistanceMeters)}:{' '}
            {guidance.nextInstruction}
          </p>
        )}
        {maneuverTotal > 0 && (
          <p className="navigation-step-progress" data-testid="walk-progress">
            Langkah {maneuverIndex + 1} dari {maneuverTotal}
            {guidance.nextDistanceMeters !== null &&
              ` · berikutnya ±${formatDistance(guidance.nextDistanceMeters)}`}
          </p>
        )}
        <small>
          {!locationReady
            ? 'GPS belum akurat · ikuti petunjuk secara manual.'
            : 'Perhatikan kondisi jalan dan rambu.'}
        </small>
      </div>
      <div className="navigation-hud-actions">
        {maneuverTotal > 1 && onNextManeuver && (
          <button
            className="navigation-next-instruction"
            type="button"
            disabled={paused}
            onClick={onNextManeuver}
          >
            Petunjuk berikutnya
          </button>
        )}
        <button
          type="button"
          onClick={onLocate}
          aria-label="Pusatkan lokasi saya"
          title="Pusatkan lokasi saya"
        >
          <CrosshairIcon size={23} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onPause}
          aria-label={paused ? 'Lanjutkan panduan' : 'Jeda panduan'}
          title={paused ? 'Lanjutkan panduan' : 'Jeda panduan'}
        >
          {paused ? (
            <PlayIcon size={23} aria-hidden="true" />
          ) : (
            <PauseIcon size={23} aria-hidden="true" />
          )}
        </button>
        <button className="navigation-report" type="button" onClick={onReport}>
          <WarningCircleIcon size={23} aria-hidden="true" />{' '}
          <span>Ada masalah</span>
        </button>
        <button
          className="navigation-help-button"
          type="button"
          aria-haspopup="dialog"
          onClick={() => help.current?.showModal()}
        >
          <QuestionIcon size={23} aria-hidden="true" /> <span>Help</span>
        </button>
      </div>
      <ActiveJourneyHelp dialog={help} />
    </section>
  );
}
