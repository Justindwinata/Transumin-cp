import { Injectable, Inject, ConflictException } from '@nestjs/common';
import { JourneyPlannerService } from '../journey/application/journey-planner.service.js';
import { ActiveJourneyService } from '../journey/application/active-journey.service.js';
import { PassengerReportService } from './passenger-report.service.js';
import {
  JOURNEY_ROUTING_PORT,
  type JourneyRoutingPort,
  type RoadTransferEstimate,
} from '../journey/application/journey-routing.port.js';
import type {
  JourneyAlternative,
  JourneyPlanRequest,
} from '../journey/domain/journey.js';
@Injectable()
export class MixedOptionsService {
  constructor(
    @Inject(JourneyPlannerService)
    private readonly planner: JourneyPlannerService,
    @Inject(PassengerReportService)
    private readonly reports: PassengerReportService,
    @Inject(ActiveJourneyService)
    private readonly journeys: ActiveJourneyService,
    @Inject(JOURNEY_ROUTING_PORT) private readonly router: JourneyRoutingPort,
  ) {}
  async discover(
    input: JourneyPlanRequest,
    reportId: string | undefined,
    owner: string | undefined,
  ) {
    const started = performance.now();
    let request: JourneyPlanRequest = input;
    const body = { report_id: reportId };
    if (body.report_id) {
      if (!owner) throw new ConflictException('Passenger owner required.');
      const report = await this.reports.get(body.report_id, owner);
      if (typeof report.active_journey_id !== 'string')
        throw new ConflictException('Journey report required.');
      const journey = await this.journeys.get(report.active_journey_id, owner);
      const plan = journey.currentPlan ?? journey.originalPlan;
      const remaining = plan.legs.slice(journey.progress.completedLegCount);
      const anchor = remaining[0]?.from;
      const affected = remaining.filter((leg) =>
        leg.entityBindings.some(
          (binding) => binding.mobilityEntityId === report.mobility_entity_id,
        ),
      );
      if (
        journey.lifecycleStatus !== 'ACTIVE' ||
        !affected.length ||
        anchor?.latitude == null ||
        anchor.longitude == null ||
        journey.progress.boardingConfirmedLegSequence === remaining[0]?.sequence
      )
        throw new ConflictException('Confirm current journey boundary first.');
      request = {
        ...request,
        origin: { latitude: anchor.latitude, longitude: anchor.longitude },
        destination: plan.destination,
        departureAt: journey.progress.recordedAt,
        networkSnapshotId: plan.routingContext.networkSnapshotId,
        personalExcludedEntityIds: [report.mobility_entity_id as string],
        personalExcludedRouteIds: [
          ...new Set(
            affected.flatMap((leg) => (leg.routeId ? [leg.routeId] : [])),
          ),
        ],
      };
    }
    if (body.report_id && !request.personalExcludedRouteIds?.length)
      throw new ConflictException(
        'Reported section has no avoidable transit route.',
      );
    const baseline = await this.planner.plan({
      ...request,
      preference: 'FASTEST',
    });
    const baselineArrival = Math.min(
      ...baseline.alternatives.map((option) => Date.parse(option.endAt)),
    );
    const unique = new Map<
      string,
      {
        name: string;
        latitude: number;
        longitude: number;
        otpStopId: string | null;
      }
    >();
    for (const journey of baseline.alternatives)
      for (const leg of journey.legs) {
        if (leg.mode === 'WALK') continue;
        for (const stop of [...leg.intermediateStops, leg.to]) {
          if (
            stop.latitude == null ||
            stop.longitude == null ||
            !Number.isFinite(stop.latitude) ||
            !Number.isFinite(stop.longitude) ||
            Math.abs(stop.latitude) > 90 ||
            Math.abs(stop.longitude) > 180
          )
            continue;
          const destinationDistance =
            Math.abs(stop.latitude - request.destination.latitude) +
            Math.abs(stop.longitude - request.destination.longitude);
          const originDistance =
            Math.abs(stop.latitude - request.origin.latitude) +
            Math.abs(stop.longitude - request.origin.longitude);
          if (
            destinationDistance < 0.003 ||
            destinationDistance > 1 ||
            originDistance < 0.003
          )
            continue;
          unique.set(`${stop.latitude}:${stop.longitude}`, {
            name: stop.name,
            latitude: stop.latitude,
            longitude: stop.longitude,
            otpStopId: stop.otpStopId,
          });
        }
      }
    // Evaluate actual stops rather than three arbitrary quartiles. Bound work
    // for the shared router; never describe a partial search as a global optimum.
    const stops = [...unique.values()];
    const selected =
      stops.length <= 32
        ? stops
        : Array.from(
            { length: 32 },
            (_, i) => stops[Math.round((i * (stops.length - 1)) / 31)]!,
          );
    type Candidate = {
      pickup: (typeof stops)[number];
      transit_prefix: JourneyAlternative;
      estimated_arrival_at: string | null;
      estimated_duration_seconds: number | null;
      road_duration_seconds: number | null;
      road_distance_meters: number | null;
      graph_sha256: string | null;
      pickup_wait_assumption_seconds: number;
      transfer_buffer_seconds: number;
      evidence_type: 'ESTIMATED';
    };
    const candidates: Candidate[] = [];
    let cursor = 0,
      evaluated = 0,
      unavailable = 0;
    const worker = async () => {
      while (cursor < selected.length && performance.now() - started < 45_000) {
        const stop = selected[cursor++]!;
        evaluated++;
        try {
          const result = await this.planner.plan({
            ...request,
            destination: { latitude: stop.latitude, longitude: stop.longitude },
            preference: 'FASTEST',
            maximumAlternatives: 3,
          });
          const prefix = [...result.alternatives]
            .filter((option) => option.legs.some((leg) => leg.mode !== 'WALK'))
            .sort((a, b) => Date.parse(a.endAt) - Date.parse(b.endAt))[0];
          if (!prefix) {
            unavailable++;
            continue;
          }
          const prefixEnd = Date.parse(prefix.endAt);
          if (
            !Number.isFinite(prefixEnd) ||
            prefixEnd < Date.parse(request.departureAt)
          ) {
            unavailable++;
            continue;
          }
          // Even zero road travel could not beat full transit: safe pruning.
          if (prefixEnd + 600_000 >= baselineArrival) continue;
          let road: RoadTransferEstimate | null = null;
          try {
            road =
              (await this.router.estimateRoadTransfer?.(
                { latitude: stop.latitude, longitude: stop.longitude },
                request.destination,
                new Date(prefixEnd + 600_000).toISOString(),
              )) ?? null;
          } catch {
            /* Missing model evidence is never a zero-minute journey. */
          }
          if (
            road &&
            (!Number.isFinite(road.durationSeconds) ||
              road.durationSeconds <= 0 ||
              !Number.isFinite(road.distanceMeters) ||
              road.distanceMeters < 0 ||
              road.graphSha256 !== this.router.routingSnapshot().graphSha256)
          )
            road = null;
          if (!road) unavailable++;
          const arrival = road
            ? prefixEnd + 600_000 + road.durationSeconds * 1000
            : null;
          candidates.push({
            pickup: stop,
            transit_prefix: prefix,
            estimated_arrival_at:
              arrival == null ? null : new Date(arrival).toISOString(),
            estimated_duration_seconds:
              arrival == null
                ? null
                : (arrival - Date.parse(request.departureAt)) / 1000,
            road_duration_seconds: road?.durationSeconds ?? null,
            road_distance_meters: road?.distanceMeters ?? null,
            graph_sha256: road?.graphSha256 ?? null,
            pickup_wait_assumption_seconds: 300,
            transfer_buffer_seconds: 300,
            evidence_type: 'ESTIMATED',
          });
        } catch {
          unavailable++;
        }
      }
    };
    await Promise.all([worker(), worker()]);
    candidates.sort(
      (a, b) =>
        (a.estimated_duration_seconds ?? Infinity) -
          (b.estimated_duration_seconds ?? Infinity) ||
        a.pickup.name.localeCompare(b.pickup.name),
    );
    return {
      data: {
        baseline_arrival_at: new Date(baselineArrival).toISOString(),
        departure_at: request.departureAt,
        candidates: candidates.slice(0, 3),
        scope: 'BOUNDED_STOP_DISCOVERY',
        maximum_candidates: 3,
        available_stop_count: stops.length,
        evaluated_stop_count: evaluated,
        unavailable_stop_count: unavailable,
        search_complete: evaluated === stops.length && unavailable === 0,
      },
    };
  }
}
