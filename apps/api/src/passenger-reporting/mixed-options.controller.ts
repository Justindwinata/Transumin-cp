import { UseFilters } from '@nestjs/common';
import { PassengerFeatureErrorFilter } from '../infrastructure/http/passenger-feature-error.filter.js';
import { randomUUID } from 'node:crypto';
import {
  Body,
  Controller,
  Headers,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import { PassengerServiceGuard } from '../journey/interface/passenger-service.guard.js';
import {
  parseRequest,
  mapAlternative,
  mapJourneyEndpoint,
} from '../journey/interface/journey.controller.js';
import { MixedOptionsService } from './mixed-options.service.js';
@Controller('journeys')
@UseGuards(PassengerServiceGuard)
@UseFilters(PassengerFeatureErrorFilter)
export class MixedOptionsController {
  constructor(
    @Inject(MixedOptionsService) private readonly service: MixedOptionsService,
  ) {}
  @Post('mixed-options')
  async discover(
    @Body() body: Parameters<typeof parseRequest>[0] & { report_id?: string },
    @Headers('x-journey-owner') owner: string | undefined,
  ) {
    const { data } = await this.service.discover(
      parseRequest(body, randomUUID()),
      body.report_id,
      owner,
    );
    return {
      data: {
        ...data,
        candidates: data.candidates.map((candidate) => ({
          ...candidate,
          pickup: mapJourneyEndpoint(candidate.pickup),
          transit_prefix: mapAlternative(candidate.transit_prefix),
        })),
      },
    };
  }
}
