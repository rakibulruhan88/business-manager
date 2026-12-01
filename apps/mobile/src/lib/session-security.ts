import type { AuthUser } from '@versity/contracts';
export function replacedSession(details: unknown) {
  return !!details && typeof details === 'object' && 'code' in details && details.code === 'SESSION_REPLACED';
}
export function targetsSession(data: Record<string, unknown> | undefined, user: AuthUser | null) {
  return !!user && !!data && data.type === 'SESSION_REPLACED' && data.userId === user.id && data.sessionVersion === user.sessionVersion;
}
