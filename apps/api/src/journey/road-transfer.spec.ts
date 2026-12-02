import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RoadTransferController } from './interface/road-transfer.controller.js';
import type { JourneyRoutingPort } from './application/journey-routing.port.js';
const valid = {
  key: 'sample',
  origin: { latitude: -6.2, longitude: 106.8 },
  destination: { latitude: -6.25, longitude: 106.75 },
  departure_at: '2026-10-02T08:00:00+07:00',
};
test('road model is estimated and explicitly separates pickup/transfer assumptions', async () => {
  const controller = new RoadTransferController({
    estimateRoadTransfer: async () => ({
      durationSeconds: 900,
      distanceMeters: 1000,
      graphSha256: 'sample',
      evidenceType: 'ESTIMATED',
    }),
  } as unknown as JourneyRoutingPort);
  const { data } = await controller.estimates({ candidates: [valid] });
  assert.equal(data[0]?.duration_seconds, 900);
  assert.equal(data[0]?.pickup_wait_assumption_seconds, 300);
  assert.equal(data[0]?.transfer_buffer_seconds, 300);
  assert.equal(data[0]?.evidence_type, 'ESTIMATED');
});
test('unreachable road is unknown, never zero time or free transport', async () => {
  const controller = new RoadTransferController({
    estimateRoadTransfer: async () => null,
  } as unknown as JourneyRoutingPort);
  const { data } = await controller.estimates({ candidates: [valid] });
  assert.equal(data[0]?.status, 'UNAVAILABLE');
  assert.equal(data[0]?.duration_seconds, null);
});
test('candidate count, invalid coordinates and spatially excessive requests are rejected', async () => {
  const controller = new RoadTransferController({} as JourneyRoutingPort);
  for (const candidates of [
    [],
    [valid, valid, valid, valid],
    [{ ...valid, origin: { latitude: NaN, longitude: 106 } }],
    [{ ...valid, origin: { latitude: 91, longitude: 106 } }],
    [{ ...valid, destination: { latitude: 0, longitude: 0 } }],
  ])
    await assert.rejects(controller.estimates({ candidates }));
});
