import { BmkgWeatherController } from './bmkg-nowcast.js';
import {
  GoogleTrafficController,
  GoogleTrafficService,
} from './google-traffic.js';
import {
  Body,
  Controller,
  Get,
  ForbiddenException,
  Query,
  Inject,
  Module,
  Param,
  Post,
  Req,
  UseGuards,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  MonitoringRestrictionsService,
  type RestrictionBody,
} from './monitoring-restrictions.service.js';
import { DisruptionModule } from '../disruption/disruption.module.js';
import { JourneyModule } from '../journey/journey.module.js';
import { AuthModule } from '../auth/auth.module.js';
import {
  AuthGuard,
  RolesGuard,
  Roles,
  type AuthRequest,
} from '../auth/auth.guard.js';
import { DatabaseModule } from '../infrastructure/database/database.module.js';
import { MonitoringService } from './monitoring.service.js';
@Controller('monitoring')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN', 'RESEARCHER_OPERATOR')
class MonitoringController {
  constructor(
    @Inject(MonitoringService) private readonly service: MonitoringService,
    @Inject(MonitoringRestrictionsService)
    private readonly restrictions: MonitoringRestrictionsService,
  ) {}
  private assertRuntime() {
    if (process.env.ADMIN_FIELD_REVIEW_ENABLED !== 'true')
      throw new ServiceUnavailableException('MONITOR_RUNTIME_NOT_CONFIGURED');
  }
  @Get() async dashboard(@Req() r: AuthRequest) {
    this.assertRuntime();
    return {
      data: await this.service.dashboard(r.principal!.roles.includes('ADMIN')),
    };
  }
  @Get('targets') @Roles('ADMIN') async targets(@Query('q') q: string) {
    this.assertRuntime();
    return { data: await this.restrictions.targets(q) };
  }
  @Post('scan') @Roles('RESEARCHER_OPERATOR') async scan(
    @Req() r: AuthRequest,
  ) {
    return { data: await this.service.scan(r.principal!.userId) };
  }
  @Post(':id/:action') async review(
    @Req() r: AuthRequest,
    @Param('id') id: string,
    @Param('action') action: string,
    @Body()
    body: RestrictionBody,
  ) {
    this.assertRuntime();
    if (['restrict', 'release'].includes(action.toLowerCase())) {
      if (!r.principal!.roles.includes('ADMIN')) throw new ForbiddenException();
      return {
        data:
          action.toLowerCase() === 'restrict'
            ? await this.restrictions.restrict(id, r.principal!.userId, body)
            : await this.restrictions.release(id, r.principal!.userId, body),
      };
    }
    return {
      data: await this.service.review(
        id,
        r.principal!.userId,
        action.toUpperCase(),
        body,
        r.principal!.roles.includes('ADMIN'),
      ),
    };
  }
}
@Controller('monitoring-bulletins')
class BulletinController {
  constructor(
    @Inject(MonitoringService) private readonly service: MonitoringService,
  ) {}
  @Get() async list() {
    if (process.env.ADMIN_FIELD_REVIEW_ENABLED !== 'true')
      throw new ServiceUnavailableException('MONITOR_RUNTIME_NOT_CONFIGURED');
    return { data: await this.service.bulletins() };
  }
}
@Module({
  imports: [DatabaseModule, AuthModule, DisruptionModule, JourneyModule],
  controllers: [
    MonitoringController,
    BulletinController,
    GoogleTrafficController,
    BmkgWeatherController,
  ],
  providers: [
    MonitoringService,
    MonitoringRestrictionsService,
    GoogleTrafficService,
  ],
})
export class MonitoringModule {}
