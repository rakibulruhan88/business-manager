import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
@Injectable()
export class TakeoverPushService {
  private readonly logger = new Logger(TakeoverPushService.name);
  constructor(@Inject(ConfigService) private config: ConfigService) {}
  async send(token: string | null, userId: string, sessionVersion: number) {
    if (!token || !this.config.get<string>('EXPO_PUSH_PROJECT_ID')) return;
    const accessToken = this.config.get<string>('EXPO_PUSH_ACCESS_TOKEN');
    try {
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST', signal: AbortSignal.timeout(5000),
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
        body: JSON.stringify({ to: token, title: 'Signed out of your store', body: 'This account was signed in on another device. Please sign in again to continue.', sound: 'default', priority: 'high', channelId: 'account-security', ttl: 3600, data: { type: 'SESSION_REPLACED', userId, sessionVersion } }),
      });
      const result = await response.json().catch(() => null) as { data?: { status?: string } } | null;
      if (!response.ok || result?.data?.status !== 'ok') this.logger.warn('Account security push was not accepted; session revocation remains enforced.');
    } catch { this.logger.warn('Account security push could not be delivered to the push service; session revocation remains enforced.'); }
  }
}
