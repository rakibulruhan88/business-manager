import { Injectable } from '@nestjs/common';
import type { HealthResponse } from '@versity/contracts';

@Injectable()
export class AppService {
  getHealth(): HealthResponse {
    return {
      status: 'ok',
      service: 'versity-inventory-api',
      timestamp: new Date().toISOString(),
    };
  }
}
