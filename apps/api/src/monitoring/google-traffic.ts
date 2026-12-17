import {
  BadRequestException,
  Body,
  Controller,
  Header,
  HttpCode,
  HttpException,
  Inject,
  Injectable,
  Post,
  Req,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard, type AuthRequest } from '../auth/auth.guard.js';

type Point = { latitude: number; longitude: number };
const intervalMs = 120_000;

function point(value: unknown): Point {
  const { latitude, longitude } = (value ?? {}) as Partial<Point>;
  if (
    typeof latitude !== 'number' ||
    !Number.isFinite(latitude) ||
    latitude < -6.95 ||
    latitude > -5.8 ||
    typeof longitude !== 'number' ||
    !Number.isFinite(longitude) ||
    longitude < 105.95 ||
    longitude > 107.5
  ) {
    throw new BadRequestException('Pilih titik dalam cakupan Jabodetabek.');
  }
  return { latitude, longitude };
}

function seconds(value: unknown) {
  if (typeof value !== 'string' || !/^\d+(?:\.\d{1,9})?s$/.test(value))
    return null;
  const parsed = Number(value.slice(0, -1));
  return parsed > 0 && parsed < 86_400 ? Math.round(parsed) : null;
}

export async function readGoogleTraffic(
  apiKey: string,
  origin: Point,
  destination: Point,
  fetcher = fetch,
) {
  let response: Response;
  try {
    response = await fetcher(
      'https://routes.googleapis.com/directions/v2:computeRoutes',
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'cache-control': 'no-store',
          'x-goog-api-key': apiKey,
          'x-goog-fieldmask':
            'routes.duration,routes.staticDuration,routes.distanceMeters',
        },
        body: JSON.stringify({
          origin: { location: { latLng: origin } },
          destination: { location: { latLng: destination } },
          travelMode: 'DRIVE',
          routingPreference: 'TRAFFIC_AWARE_OPTIMAL',
        }),
        signal: AbortSignal.timeout(6500),
      },
    );
  } catch {
    throw new ServiceUnavailableException(
      'Google Routes sedang tidak dapat dihubungi.',
    );
  }
  if (!response.ok)
    throw new ServiceUnavailableException(
      'Pembaruan Google Routes tidak tersedia.',
    );
  const result = (await response.json().catch(() => null)) as {
    routes?: {
      duration?: string;
      staticDuration?: string;
      distanceMeters?: number;
    }[];
  } | null;
  const route = Array.isArray(result?.routes) ? result.routes[0] : undefined;
  const duration = seconds(route?.duration);
  const baseline = seconds(route?.staticDuration);
  const distance = route?.distanceMeters;
  if (
    !duration ||
    !baseline ||
    typeof distance !== 'number' ||
    !Number.isSafeInteger(distance) ||
    distance < 1
  ) {
    throw new ServiceUnavailableException(
      'Google Routes tidak mengembalikan estimasi untuk titik ini.',
    );
  }
  return {
    provider: 'GOOGLE_MAPS',
    evidence_type: 'TRAFFIC_AWARE_ESTIMATE',
    duration_seconds: duration,
    static_duration_seconds: baseline,
    distance_meters: distance,
    checked_at: new Date().toISOString(),
  } as const;
}

@Injectable()
export class GoogleTrafficService {
  private readonly nextByUser = new Map<string, number>();

  async estimate(
    user: string,
    body: { origin?: unknown; destination?: unknown } | null,
  ) {
    const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
    if (!key)
      throw new ServiceUnavailableException('Google Routes belum diaktifkan.');
    const origin = point(body?.origin);
    const destination = point(body?.destination);
    if (
      origin.latitude === destination.latitude &&
      origin.longitude === destination.longitude
    )
      throw new BadRequestException(
        'Pilih titik awal dan tujuan yang berbeda.',
      );
    const now = Date.now();
    for (const [id, until] of this.nextByUser) {
      if (until <= now) this.nextByUser.delete(id);
    }
    if (this.nextByUser.has(user) || this.nextByUser.size >= 40)
      throw new HttpException(
        'Tunggu sebelum meminta pembaruan lalu lintas.',
        429,
      );
    this.nextByUser.set(user, now + intervalMs);
    return readGoogleTraffic(key, origin, destination);
  }
}

@Controller('traffic')
@UseGuards(AuthGuard)
export class GoogleTrafficController {
  constructor(
    @Inject(GoogleTrafficService)
    private readonly traffic: GoogleTrafficService,
  ) {}

  @Post('estimate')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async estimate(
    @Req() request: AuthRequest,
    @Body() body: { origin?: unknown; destination?: unknown },
  ) {
    return {
      data: await this.traffic.estimate(request.principal!.userId, body),
    };
  }
}
