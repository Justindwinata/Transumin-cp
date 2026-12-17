import type { Journey } from './passenger';

/** Legacy boundary comparison; the live chooser uses server-ranked mixed discovery. */
export function hybridOptions(journeys: readonly Journey[]) {
  const valid = journeys.filter((journey) =>
    Number.isFinite(Date.parse(journey.end_at)),
  );
  const baselineArrival = Math.min(
    ...valid.map((journey) => Date.parse(journey.end_at)),
  );
  const candidates = valid.flatMap((journey) =>
    journey.segments.flatMap((leg, index) => {
      const destination = journey.segments.at(-1)?.to;
      if (
        leg.mode === 'WALK' ||
        !destination ||
        leg.to.latitude == null ||
        leg.to.longitude == null ||
        destination.latitude == null ||
        destination.longitude == null
      )
        return [];
      const lat = leg.to.latitude,
        lon = leg.to.longitude;
      if (
        ![lat, lon, destination.latitude, destination.longitude].every(
          Number.isFinite,
        ) ||
        Math.abs(lat) > 90 ||
        Math.abs(lon) > 180 ||
        Math.abs(destination.latitude) > 90 ||
        Math.abs(destination.longitude) > 180
      )
        return [];
      // Only a scheduled alighting boundary; no fabricated intermediate-stop time.
      if (
        Math.abs(lat - destination.latitude) +
          Math.abs(lon - destination.longitude) <
        0.003
      )
        return [];
      const budget =
        Math.floor((baselineArrival - Date.parse(leg.end_at)) / 60000) - 5;
      if (!Number.isFinite(budget) || budget <= 0) return [];
      return [
        {
          key: `${lat}:${lon}`,
          pickup: leg.to,
          destination,
          arrivalAt: leg.end_at,
          transitLegs: journey.segments.slice(0, index + 1),
          availableMinutes: budget,
          transferBufferMinutes: 5 as const,
          prefixJourney: null as Journey | null,
        },
      ];
    }),
  );
  const unique = new Map<string, (typeof candidates)[number]>();
  for (const option of candidates)
    if (
      !unique.has(option.key) ||
      unique.get(option.key)!.availableMinutes < option.availableMinutes
    )
      unique.set(option.key, option);
  return [...unique.values()]
    .sort(
      (a, b) =>
        b.availableMinutes - a.availableMinutes || a.key.localeCompare(b.key),
    )
    .slice(0, 3);
}

/** Absolute times include initial waiting; round only when formatting the UI. */
export function mixedTiming(input: {
  departureAt: string;
  prefixArrivalAt: string;
  roadSeconds: number | null | undefined;
  pickupWaitSeconds: number;
  transferSeconds: number;
  manualMinutes?: number;
}) {
  const start = Date.parse(input.departureAt);
  const prefix = Date.parse(input.prefixArrivalAt);
  const manual = input.manualMinutes;
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(prefix) ||
    prefix < start ||
    ![input.pickupWaitSeconds, input.transferSeconds].every(
      (n) => Number.isFinite(n) && n >= 0,
    ) ||
    (manual !== undefined &&
      (!Number.isFinite(manual) || manual < 1 || manual > 240))
  )
    return null;
  const onward =
    manual === undefined
      ? typeof input.roadSeconds === 'number' &&
        Number.isFinite(input.roadSeconds) &&
        input.roadSeconds > 0
        ? input.roadSeconds + input.pickupWaitSeconds
        : null
      : manual * 60;
  if (onward === null) return null;
  const arrival = prefix + (input.transferSeconds + onward) * 1000;
  return {
    arrivalAt: new Date(arrival).toISOString(),
    durationSeconds: (arrival - start) / 1000,
  };
}
