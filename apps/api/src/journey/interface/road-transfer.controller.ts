import { isExplicitDateTime } from './journey.controller.js';
import { UseFilters } from '@nestjs/common';
import { PassengerFeatureErrorFilter } from '../../infrastructure/http/passenger-feature-error.filter.js';
import {
  BadRequestException,
  Body,
  Controller,
  Inject,
  Post,
} from '@nestjs/common';
import {
  JOURNEY_ROUTING_PORT,
  type JourneyRoutingPort,
} from '../application/journey-routing.port.js';
import type { GeoPoint } from '../domain/journey.js';

@Controller('journeys')
@UseFilters(PassengerFeatureErrorFilter)
export class RoadTransferController {
  constructor(
    @Inject(JOURNEY_ROUTING_PORT) private readonly router: JourneyRoutingPort,
  ) {}
  @Post('road-estimates')
  async estimates(@Body() body: { candidates?: unknown }) {
    if (
      !Array.isArray(body?.candidates) ||
      body.candidates.length < 1 ||
      body.candidates.length > 3
    )
      throw new BadRequestException('Provide 1–3 transfer candidates.');
    const point = (input: unknown): input is GeoPoint =>
      typeof input === 'object' &&
      input !== null &&
      'latitude' in input &&
      'longitude' in input &&
      typeof input.latitude === 'number' &&
      typeof input.longitude === 'number' &&
      Number.isFinite(input.latitude) &&
      Number.isFinite(input.longitude) &&
      Math.abs(input.latitude) <= 90 &&
      Math.abs(input.longitude) <= 180;
    const candidates = body.candidates.map((input) => {
      if (
        !input ||
        typeof input !== 'object' ||
        !('key' in input) ||
        typeof input.key !== 'string' ||
        input.key.length > 100 ||
        !('origin' in input) ||
        !point(input.origin) ||
        !('destination' in input) ||
        !point(input.destination) ||
        !('departure_at' in input) ||
        typeof input.departure_at !== 'string' ||
        !isExplicitDateTime(input.departure_at)
      )
        throw new BadRequestException('Invalid transfer point or departure.');
      // Bound spatial work to the urban-region transfer use case.
      if (
        Math.abs(input.origin.latitude - input.destination.latitude) +
          Math.abs(input.origin.longitude - input.destination.longitude) >
        1
      )
        throw new BadRequestException(
          'Transfer exceeds supported regional extent.',
        );
      return {
        key: input.key,
        origin: input.origin,
        destination: input.destination,
        departureAt: input.departure_at,
      };
    });
    const data = [];
    for (const candidate of candidates) {
      try {
        const estimate = await this.router.estimateRoadTransfer?.(
          candidate.origin,
          candidate.destination,
          candidate.departureAt,
        );
        data.push({
          key: candidate.key,
          status: estimate ? ('AVAILABLE' as const) : ('UNAVAILABLE' as const),
          duration_seconds: estimate?.durationSeconds ?? null,
          distance_meters: estimate?.distanceMeters ?? null,
          graph_sha256: estimate?.graphSha256 ?? null,
          evidence_type: 'ESTIMATED' as const,
          profile: 'CAR' as const,
          pickup_wait_assumption_seconds: 300,
          transfer_buffer_seconds: 300,
        });
      } catch {
        data.push({
          key: candidate.key,
          status: 'UNAVAILABLE' as const,
          duration_seconds: null,
          distance_meters: null,
          graph_sha256: null,
          evidence_type: 'ESTIMATED' as const,
          profile: 'CAR' as const,
          pickup_wait_assumption_seconds: 300,
          transfer_buffer_seconds: 300,
        });
      }
    }
    return { data };
  }
}
