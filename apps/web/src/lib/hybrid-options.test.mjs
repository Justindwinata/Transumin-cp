import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hybridOptions } from './hybrid-options.ts';
const journey = {
  journey_id: 'sample',
  end_at: '2026-10-02T02:00:00Z',
  segments: [
    {
      sequence: 0,
      mode: 'TRANSJAKARTA',
      end_at: '2026-10-02T01:20:00Z',
      to: { name: 'Joglo SAMPLE', latitude: -6.2, longitude: 106.7 },
    },
    {
      sequence: 1,
      mode: 'WALK',
      end_at: '2026-10-02T02:00:00Z',
      to: { name: 'Meruya SAMPLE', latitude: -6.25, longitude: 106.75 },
    },
  ],
};
test('hybrid time budget uses scheduled alighting, full-transit arrival and explicit transfer buffer', () => {
  const [option] = hybridOptions([journey]);
  assert.equal(option.availableMinutes, 35);
  assert.equal(option.pickup.name, 'Joglo SAMPLE');
  assert.equal(option.transitLegs.length, 1);
  assert.equal(option.transferBufferMinutes, 5);
  assert.equal('providerEta' in option, false);
});
test('invalid coordinates, no transit and destination alighting do not create fake hybrid choices', () => {
  assert.deepEqual(hybridOptions([]), []);
  assert.deepEqual(
    hybridOptions([{ ...journey, segments: [journey.segments[1]] }]),
    [],
  );
  assert.deepEqual(
    hybridOptions([
      {
        ...journey,
        segments: journey.segments.map((leg) => ({
          ...leg,
          to: { ...leg.to, latitude: NaN },
        })),
      },
    ]),
    [],
  );
});

test('mixed total includes waiting before transit, buffer, pickup and road in exact seconds', async () => {
  const { mixedTiming } = await import('./hybrid-options.ts');
  const input = {
    departureAt: '2026-10-02T08:00:00+07:00',
    prefixArrivalAt: '2026-10-02T08:20:19+07:00',
    roadSeconds: 319,
    pickupWaitSeconds: 300,
    transferSeconds: 300,
  };
  assert.deepEqual(mixedTiming(input), {
    arrivalAt: '2026-10-02T01:35:38.000Z',
    durationSeconds: 2138,
  });
  assert.equal(
    mixedTiming({ ...input, manualMinutes: 10 }).durationSeconds,
    2119,
  );
  for (const n of [NaN, Infinity, -1, 0, 0.5, 241])
    assert.equal(mixedTiming({ ...input, manualMinutes: n }), null);
  assert.equal(mixedTiming({ ...input, roadSeconds: null }), null);
  assert.equal(mixedTiming({ ...input, roadSeconds: NaN }), null);
  assert.equal(
    mixedTiming({ ...input, roadSeconds: null, manualMinutes: 10 })
      .durationSeconds,
    2119,
  );
  assert.equal(mixedTiming({ ...input, departureAt: 'invalid' }), null);
});
