import {
  Catch,
  HttpException,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { ServerResponse } from 'node:http';

/** Canonical envelope for the additive passenger-assistance endpoints. */
@Catch()
export class PassengerFeatureErrorFilter implements ExceptionFilter {
  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<ServerResponse>();
    const status = error instanceof HttpException ? error.getStatus() : 500;
    const code =
      status === 400
        ? 'INVALID_PARAMETER'
        : status === 404
          ? 'NOT_FOUND'
          : status === 409
            ? 'PERSONAL_ALTERNATIVE_STALE'
            : status === 503
              ? 'ROUTER_UNAVAILABLE'
              : 'REQUEST_FAILED';
    const message =
      status === 500
        ? 'Layanan belum dapat menyelesaikan permintaan ini.'
        : error instanceof HttpException
          ? error.message
          : 'Permintaan belum dapat diselesaikan.';
    response.statusCode = status;
    response.setHeader('content-type', 'application/json');
    response.setHeader('cache-control', 'no-store');
    response.end(
      JSON.stringify({ error: { code, message, request_id: randomUUID() } }),
    );
  }
}
