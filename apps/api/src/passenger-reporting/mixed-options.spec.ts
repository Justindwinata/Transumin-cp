import { parseRequest } from '../journey/interface/journey.controller.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MixedOptionsService } from './mixed-options.service.js';
import type { JourneyPlannerService } from '../journey/application/journey-planner.service.js';
import type { ActiveJourneyService } from '../journey/application/active-journey.service.js';
import type { PassengerReportService } from './passenger-report.service.js';
import type { JourneyRoutingPort } from '../journey/application/journey-routing.port.js';
import type { JourneyPlanRequest } from '../journey/domain/journey.js';
const body = {
  origin: { latitude: -6.2, longitude: 106.8 },
  destination: { latitude: -6.3, longitude: 106.9 },
  departure_at: '2026-10-02T08:00:00+07:00',
  network_snapshot_id: '43fb9a29-0c89-5c72-8826-e3dc2adcfb1f',
  preference: 'FASTEST' as const,
};
const stops = Array.from({ length: 8 }, (_, i) => ({
  name: `SIMULASI stop ${i}`,
  otpStopId: `sample:${i}`,
  latitude: -6.21 - i * 0.005,
  longitude: 106.81 + i * 0.005,
}));
const leg = {
  sequence: 0,
  mode: 'TRANSJAKARTA',
  from: stops[0],
  to: body.destination,
  intermediateStops: stops,
  entityBindings: [],
  operationalFlags: [],
  durationSeconds: 1200,
  distanceMeters: 1000,
  startAt: '2026-10-02T01:00:00Z',
  endAt: '2026-10-02T02:00:00Z',
};
const baseline = {
  journeyId: 'sample',
  origin: body.origin,
  destination: body.destination,
  startAt: leg.startAt,
  endAt: leg.endAt,
  legs: [leg],
  routingContext: { networkSnapshotId: body.network_snapshot_id },
};
test('mixed discovery evaluates all eight real stops and ranks the fastest combined arrival, not three quartiles', async () => {
  const calls: JourneyPlanRequest[] = [];
  const planner = {
    plan: async (request: JourneyPlanRequest) => {
      calls.push(request);
      return {
        alternatives: [
          calls.length === 1
            ? baseline
            : {
                ...baseline,
                endAt: '2026-10-02T01:20:00Z',
                legs: [{ ...leg, endAt: '2026-10-02T01:20:00Z' }],
              },
        ],
      };
    },
  };
  const controller = new MixedOptionsService(
    planner as unknown as JourneyPlannerService,
    {} as PassengerReportService,
    {} as ActiveJourneyService,
    {
      estimateRoadTransfer: async (point: { latitude: number }) => {
        assert.deepEqual(Object.keys(point).sort(), ['latitude', 'longitude']);
        return {
          durationSeconds: point.latitude === stops[1]!.latitude ? 60 : 1200,
          distanceMeters: 1000,
          graphSha256: 'sample-graph',
          evidenceType: 'ESTIMATED',
        };
      },
      routingSnapshot: () => ({ graphSha256: 'sample-graph' }),
    } as unknown as JourneyRoutingPort,
  );
  const { data } = await controller.discover(
    parseRequest(body, 'sample'),
    undefined,
    'owner',
  );
  assert.equal(calls.length, 9);
  assert.equal(data.evaluated_stop_count, 8);
  assert.equal(data.search_complete, true);
  assert.equal(data.candidates[0]!.pickup.name, stops[1]!.name);
  assert.equal(data.candidates[0]!.estimated_duration_seconds, 1860);
  assert.equal(
    data.candidates[0]!.estimated_arrival_at,
    '2026-10-02T01:31:00.000Z',
  );
  assert.equal(data.candidates.length, 3);
  assert.ok(
    calls
      .slice(1)
      .every(
        (request) =>
          request.maximumAlternatives === 3 &&
          request.destination.latitude !== body.destination.latitude,
      ),
  );
  assert.ok(
    data.candidates.every(
      (candidate) => candidate.transit_prefix.endAt === '2026-10-02T01:20:00Z',
    ),
  );
});
test('invalid discovery coordinates reject before routing', () => {
  assert.throws(() =>
    parseRequest(
      { ...body, origin: { latitude: 91, longitude: 106 } },
      'sample',
    ),
  );
});

test('discovery exposes bounded coverage and never turns a missing or mismatched road model into zero travel', async () => {
  const calls: JourneyPlanRequest[] = [];
  const many = Array.from({ length: 40 }, (_, i) => ({
    ...stops[0]!,
    name: `SIMULASI UJI ${i}`,
    latitude: -6.21 - i * 0.005,
    longitude: 106.81,
  }));
  const planner = {
    plan: async (request: JourneyPlanRequest) => {
      calls.push(request);
      return {
        alternatives: [
          {
            ...baseline,
            destination: request.destination,
            endAt: calls.length === 1 ? baseline.endAt : '2026-10-02T01:20:00Z',
            legs: [{ ...leg, intermediateStops: many }],
          },
        ],
      };
    },
  };
  const router = {
    estimateRoadTransfer: async () => ({
      durationSeconds: 120,
      distanceMeters: 100,
      graphSha256: 'wrong-snapshot',
    }),
    routingSnapshot: () => ({ graphSha256: 'expected-snapshot' }),
  };
  const service = new MixedOptionsService(
    planner as unknown as JourneyPlannerService,
    {} as PassengerReportService,
    {} as ActiveJourneyService,
    router as unknown as JourneyRoutingPort,
  );
  const { data } = await service.discover(
    parseRequest(body, 'sample'),
    undefined,
    'sample-owner',
  );
  assert.equal(calls.length, 33);
  assert.equal(data.available_stop_count, 40);
  assert.equal(data.evaluated_stop_count, 32);
  assert.equal(data.search_complete, false);
  assert.equal(data.unavailable_stop_count, 32);
  assert.equal(data.candidates.length, 3);
  assert.ok(
    data.candidates.every(
      (c) =>
        c.estimated_duration_seconds === null &&
        c.estimated_arrival_at === null &&
        c.road_duration_seconds === null,
    ),
  );
});

test('mixed prefixes prefer earliest arrival including initial waiting, not shortest in-vehicle duration', async () => {
  const planner = {
    plan: async (request: JourneyPlanRequest) => ({
      alternatives:
        request.destination.latitude === body.destination.latitude
          ? [baseline]
          : [
              {
                ...baseline,
                journeyId: 'SIMULASI-short-but-late',
                destination: request.destination,
                startAt: '2026-10-02T01:30:00Z',
                endAt: '2026-10-02T01:40:00Z',
                durationSeconds: 600,
              },
              {
                ...baseline,
                journeyId: 'SIMULASI-early-arrival',
                destination: request.destination,
                endAt: '2026-10-02T01:20:00Z',
                durationSeconds: 1200,
              },
            ],
    }),
  };
  const router = {
    estimateRoadTransfer: async () => ({
      durationSeconds: 60,
      distanceMeters: 100,
      graphSha256: 'sample-graph',
    }),
    routingSnapshot: () => ({ graphSha256: 'sample-graph' }),
  };
  const service = new MixedOptionsService(
    planner as unknown as JourneyPlannerService,
    {} as PassengerReportService,
    {} as ActiveJourneyService,
    router as unknown as JourneyRoutingPort,
  );
  const { data } = await service.discover(
    parseRequest(body, 'sample'),
    undefined,
    'sample-owner',
  );
  assert.ok(data.candidates.length > 0);
  assert.ok(
    data.candidates.every(
      (c) =>
        c.transit_prefix.journeyId === 'SIMULASI-early-arrival' &&
        c.estimated_duration_seconds === 1860,
    ),
  );
});

test('owned report discovery retains confirmed anchor, recorded time, snapshot and avoidance on every branch', async () => {
  const calls: JourneyPlanRequest[] = [];
  const owner = 'SIMULASI-owner';
  const recordedAt = '2026-10-02T01:05:00Z';
  const plan = {
    ...baseline,
    legs: [
      {
        ...leg,
        routeId: 'SIMULASI-closed-route',
        entityBindings: [{ mobilityEntityId: 'SIMULASI-entity' }],
      },
    ],
  };
  const reports = {
    get: async (_id: string, actualOwner: string) => {
      assert.equal(actualOwner, owner);
      return {
        active_journey_id: 'SIMULASI-journey',
        mobility_entity_id: 'SIMULASI-entity',
      };
    },
  };
  const journeys = {
    get: async (_id: string, actualOwner: string) => {
      assert.equal(actualOwner, owner);
      return {
        lifecycleStatus: 'ACTIVE',
        currentPlan: plan,
        progress: {
          completedLegCount: 0,
          boardingConfirmedLegSequence: null,
          recordedAt,
        },
      };
    },
  };
  const planner = {
    plan: async (request: JourneyPlanRequest) => {
      calls.push(request);
      return {
        alternatives: [
          {
            ...baseline,
            endAt: calls.length === 1 ? baseline.endAt : '2026-10-02T01:20:00Z',
          },
        ],
      };
    },
  };
  const router = {
    estimateRoadTransfer: async () => ({
      durationSeconds: 60,
      distanceMeters: 100,
      graphSha256: 'sample-graph',
    }),
    routingSnapshot: () => ({ graphSha256: 'sample-graph' }),
  };
  const service = new MixedOptionsService(
    planner as unknown as JourneyPlannerService,
    reports as unknown as PassengerReportService,
    journeys as unknown as ActiveJourneyService,
    router as unknown as JourneyRoutingPort,
  );
  const { data } = await service.discover(
    parseRequest(body, 'sample'),
    '00000000-0000-4000-8000-000000000001',
    owner,
  );
  assert.ok(calls.length > 1);
  for (const request of calls) {
    assert.deepEqual(request.origin, {
      latitude: stops[0]!.latitude,
      longitude: stops[0]!.longitude,
    });
    assert.equal(request.departureAt, recordedAt);
    assert.equal(request.networkSnapshotId, body.network_snapshot_id);
    assert.deepEqual(request.personalExcludedEntityIds, ['SIMULASI-entity']);
    assert.deepEqual(request.personalExcludedRouteIds, [
      'SIMULASI-closed-route',
    ]);
  }
  assert.equal(data.departure_at, recordedAt);
  assert.equal(data.candidates[0]!.estimated_duration_seconds, 1560);
});
