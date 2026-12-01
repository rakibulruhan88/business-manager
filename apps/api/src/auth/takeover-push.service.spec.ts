import { TakeoverPushService } from './takeover-push.service.js';
describe('account takeover push transport', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('skips unconfigured projects and missing destinations', async () => {
    const send = vi.fn(); vi.stubGlobal('fetch', send);
    await new TakeoverPushService({ get: () => undefined } as never).send('ExpoPushToken[test]', 'user', 1);
    await new TakeoverPushService({ get: () => 'project' } as never).send(null, 'user', 1);
    expect(send).not.toHaveBeenCalled();
  });
  it('sends only the old account/version and security message to the fixed Expo endpoint', async () => {
    const send = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: { status: 'ok', id: 'ticket' } }) }); vi.stubGlobal('fetch', send);
    await new TakeoverPushService({ get: (key: string) => key === 'EXPO_PUSH_PROJECT_ID' ? 'project' : 'private-server-token' } as never).send('ExpoPushToken[destination123]', 'account-id', 6);
    const [url, options] = send.mock.calls[0];
    expect(url).toBe('https://exp.host/--/api/v2/push/send');
    const body = JSON.parse(options.body);
    expect(body.data).toEqual({ type: 'SESSION_REPLACED', userId: 'account-id', sessionVersion: 6 });
    expect(body.channelId).toBe('account-security');
    expect(options.headers.Authorization).toBe('Bearer private-server-token');
    expect(options.body).not.toContain('private-server-token');
  });
  it('contains network failure without exposing credentials or failing login', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await expect(new TakeoverPushService({ get: () => 'configured' } as never).send('ExpoPushToken[destination123]', 'account', 1)).resolves.toBeUndefined();
  });
});
