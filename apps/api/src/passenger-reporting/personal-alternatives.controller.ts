import { UseFilters } from '@nestjs/common';
import { PassengerFeatureErrorFilter } from '../infrastructure/http/passenger-feature-error.filter.js';
import {
  Controller,
  Post,
  Param,
  Headers,
  Inject,
  UseGuards,
} from '@nestjs/common';
import { PassengerServiceGuard } from '../journey/interface/passenger-service.guard.js';
import {
  mapAlternative,
  mapJourneyEndpoint,
} from '../journey/interface/journey.controller.js';
import { PersonalAlternativesService } from './personal-alternatives.service.js';
@Controller('passenger-reports')
@UseGuards(PassengerServiceGuard)
@UseFilters(PassengerFeatureErrorFilter)
export class PersonalAlternativesController {
  constructor(
    @Inject(PersonalAlternativesService)
    private readonly service: PersonalAlternativesService,
  ) {}
  @Post(':reportId/alternatives')
  async alternatives(
    @Param('reportId') reportId: string,
    @Headers('x-journey-owner') owner: string | undefined,
  ) {
    const { data } = await this.service.alternatives(reportId, owner);
    return {
      data: {
        ...data,
        anchor: mapJourneyEndpoint(data.anchor),
        destination: mapJourneyEndpoint(data.destination),
        alternatives: data.alternatives.map(mapAlternative),
      },
    };
  }
}
