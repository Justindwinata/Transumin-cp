import { PersonalAlternativesController } from './personal-alternatives.controller.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NotFoundException } from '@nestjs/common';
import { PersonalAlternativesService } from './personal-alternatives.service.js';
import type { PassengerReportService } from './passenger-report.service.js';
import type { ActiveJourneyService } from '../journey/application/active-journey.service.js';
import type { JourneyPlannerService } from '../journey/application/journey-planner.service.js';
import {
  JourneyRoutingError,
  type JourneyPlanRequest,
} from '../journey/domain/journey.js';

const leg = {
  sequence: 0,
  mode: 'TRANSJAKARTA',
  otpMode: 'BUS',
  from: { name: 'A', latitude: -6.2, longitude: 106.8 },
  to: { name: 'B', latitude: -6.3, longitude: 106.9 },
  startAt: '2026-10-02T01:00:00Z',
  endAt: '2026-10-02T01:20:00Z',
  durationSeconds: 1200,
  distanceMeters: 1000,
  routeId: 'feed:6H',
  routeShortName: '6H',
  tripId: null,
  serviceDate: '2026-10-02',
  timingPrecision: 'EXACT_SCHEDULE',
  intermediateStops: [],
  entityBindings: [{ mobilityEntityId: 'entity-6h' }],
  operationalFlags: [],
};
const option = {
  journeyId: 'candidate',
  origin: leg.from,
  destination: leg.to,
  startAt: leg.startAt,
  endAt: leg.endAt,
  durationSeconds: 1200,
  transferCount: 0,
  walkingDistanceMeters: 0,
  legs: [{ ...leg, routeId: 'feed:6A', routeShortName: '6A' }],
  routingContext: { networkSnapshotId: 'snapshot' },
};
function setup({
  boarded = false,
  noPath = false,
  unavailable = false,
  related = true,
  ownerMissing = false,
} = {}) {
  let requested: JourneyPlanRequest | undefined;
  const reports = {
    get: async (_id: string, owner: string) => {
      if (ownerMissing || owner !== 'owner') throw new NotFoundException();
      return {
        active_journey_id: 'journey',
        mobility_entity_id: related ? 'entity-6h' : 'other',
      };
    },
  };
  const journeys = {
    get: async () => ({
      journeyId: 'journey',
      lifecycleStatus: 'ACTIVE',
      originalPlan: { ...option, legs: [leg] },
      progress: {
        completedLegCount: 0,
        recordedAt: leg.startAt,
        revision: 2,
        boardingConfirmedLegSequence: boarded ? 0 : null,
        alightingConfirmedLegSequence: null,
      },
    }),
  };
  const planner = {
    plan: async (request: JourneyPlanRequest) => {
      requested = request;
      if (unavailable) throw new Error('upstream');
      if (noPath) throw new JourneyRoutingError('NO_ROUTE', 'no route');
      return { alternatives: [option] };
    },
  };
  return {
    controller: new PersonalAlternativesService(
      reports as unknown as PassengerReportService,
      journeys as unknown as ActiveJourneyService,
      planner as unknown as JourneyPlannerService,
    ),
    request: () => requested,
  };
}
test('unverified report immediately generates private alternatives with server-derived route avoidance', async () => {
  const fixture = setup();
  const result = await fixture.controller.alternatives('report', 'owner');
  assert.equal(result.data.status, 'AVAILABLE');
  assert.equal(result.data.scope, 'PERSONAL_AVOIDANCE');
  assert.deepEqual(fixture.request()?.personalExcludedRouteIds, ['feed:6H']);
  assert.equal(fixture.request()?.departureAt, leg.startAt);
  assert.equal(result.data.progress_revision, 2);
});
test('another owner cannot obtain report alternatives', async () => {
  await assert.rejects(
    setup().controller.alternatives('report', 'other'),
    NotFoundException,
  );
});
test('reported entity must still belong to remaining journey', async () => {
  await assert.rejects(
    setup({ related: false }).controller.alternatives('report', 'owner'),
  );
});
test('onboard passengers must confirm alighting before route calculation', async () => {
  const f = setup({ boarded: true });
  assert.equal(
    (await f.controller.alternatives('report', 'owner')).data.status,
    'CONFIRM_ALIGHTING',
  );
  assert.equal(f.request(), undefined);
});
test('no path offers direct handoff but upstream failure is not called no path', async () => {
  assert.equal(
    (await setup({ noPath: true }).controller.alternatives('report', 'owner'))
      .data.status,
    'NO_TRANSIT',
  );
  await assert.rejects(
    setup({ unavailable: true }).controller.alternatives('report', 'owner'),
  );
});

test('personal endpoint serializes canonical endpoint names without leaking domain-only fields', async () => {
  const fixture = setup();
  const controller = new PersonalAlternativesController(fixture.controller);
  const { data } = await controller.alternatives('report', 'owner');
  assert.ok(Object.hasOwn(data.anchor, 'otp_stop_id'));
  assert.equal(Object.hasOwn(data.anchor, 'otpStopId'), false);
  assert.ok(Object.hasOwn(data.destination, 'otp_stop_id'));
});
