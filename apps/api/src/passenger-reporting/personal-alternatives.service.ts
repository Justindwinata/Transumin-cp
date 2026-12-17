import {
  Injectable,
  Inject,
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PassengerReportService } from './passenger-report.service.js';
import { ActiveJourneyService } from '../journey/application/active-journey.service.js';
import { JourneyPlannerService } from '../journey/application/journey-planner.service.js';
import { JourneyRoutingError } from '../journey/domain/journey.js';

@Injectable()
export class PersonalAlternativesService {
  constructor(
    @Inject(PassengerReportService)
    private readonly reports: PassengerReportService,
    @Inject(ActiveJourneyService)
    private readonly journeys: ActiveJourneyService,
    @Inject(JourneyPlannerService)
    private readonly planner: JourneyPlannerService,
  ) {}

  async alternatives(reportId: string, owner: string | undefined) {
    if (!owner) throw new BadRequestException('Journey owner is required.');
    const report = await this.reports.get(reportId, owner);
    if (typeof report.active_journey_id !== 'string')
      throw new BadRequestException('Report must belong to a journey.');
    const journey = await this.journeys.get(report.active_journey_id, owner);
    if (journey.lifecycleStatus !== 'ACTIVE')
      throw new ConflictException('Journey is no longer active.');
    const plan = journey.currentPlan ?? journey.originalPlan;
    const remaining = plan.legs.slice(journey.progress.completedLegCount);
    const affected = remaining.filter((leg) =>
      leg.entityBindings.some(
        (binding) => binding.mobilityEntityId === report.mobility_entity_id,
      ),
    );
    if (!affected.length)
      throw new ConflictException(
        'Reported entity is not in the remaining journey.',
      );
    const anchor = remaining[0]?.from;
    if (anchor?.latitude == null || anchor.longitude == null)
      throw new ConflictException('Confirmed boundary has no coordinates.');
    const base = {
      report_id: reportId,
      original_journey_id: journey.journeyId,
      progress_revision: journey.progress.revision,
      scope: 'PERSONAL_AVOIDANCE' as const,
      anchor,
      destination: plan.legs.at(-1)!.to,
      requires_anchor_confirmation:
        journey.progress.boardingConfirmedLegSequence ===
        remaining[0]?.sequence,
    };
    if (base.requires_anchor_confirmation)
      return {
        data: { ...base, status: 'CONFIRM_ALIGHTING', alternatives: [] },
      };
    const excluded = [
      ...new Set(affected.flatMap((leg) => (leg.routeId ? [leg.routeId] : []))),
    ];
    if (!excluded.length)
      throw new ConflictException(
        'Bagian yang dilaporkan belum dapat dihindari melalui pengecualian trayek. Pilih titik layanan lain atau kendaraan daring.',
      );
    try {
      const result = await this.planner.plan({
        origin: { latitude: anchor.latitude, longitude: anchor.longitude },
        destination: plan.destination,
        departureAt: journey.progress.recordedAt,
        networkSnapshotId: plan.routingContext.networkSnapshotId,
        preference: 'FASTEST',
        personalExcludedRouteIds: excluded,
        personalExcludedEntityIds: [report.mobility_entity_id as string],
      });
      const transit = result.alternatives.filter((option) =>
        option.legs.some((leg) => leg.mode !== 'WALK'),
      );
      return {
        data: {
          ...base,
          status: transit.length ? 'AVAILABLE' : 'NO_TRANSIT',
          alternatives: transit,
        },
      };
    } catch (error) {
      if (
        error instanceof JourneyRoutingError &&
        ['NO_ROUTE', 'NO_VALID_ROUTE_AFTER_STATE_VALIDATION'].includes(
          error.code,
        )
      )
        return { data: { ...base, status: 'NO_TRANSIT', alternatives: [] } };
      throw new ServiceUnavailableException(
        'Pencarian alternatif sedang tidak tersedia. Coba lagi.',
      );
    }
  }
}
