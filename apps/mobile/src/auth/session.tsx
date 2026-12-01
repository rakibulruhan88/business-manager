import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { Alert, AppState } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { ownProfile } from '../lib/account-draft';
import type { AccountDetails, AuthUser } from '@versity/contracts';
import { ApiError, createApi } from '../lib/api';

import { replacedSession } from '../lib/session-security';

const TOKEN_KEY = 'versity.mobile.session.v1';
type Session = { user: AuthUser | null; token: string | null };
const empty: Session = { user: null, token: null };
type Context = Session & {
  ready: boolean; problem: string | null; notice: string | null;
  signIn: (identifier: string, password: string) => Promise<void>;
  signOut: () => Promise<void>; restore: () => Promise<void>;
  applyAccount: (account: AccountDetails) => void;
  endLocalSession: (message: string) => Promise<void>;
  api: ReturnType<typeof createApi>;
};
const SessionContext = createContext<Context | null>(null);
export function SessionProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session>(empty);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const currentToken = useRef<string | null>(null);
  const checking = useRef(false);
  const invalidate = useCallback(async (token: string, message = 'Your session has expired. Please sign in again.') => {
    if (currentToken.current !== token) return;
    currentToken.current = null;
    setSession(empty);
    setNotice(message);
    try { await SecureStore.deleteItemAsync(TOKEN_KEY); }
    catch { setProblem('Could not clear the saved session. Please retry.'); }
  }, []);
  const rejectSession = useCallback(async (token: string, error: ApiError) => {
    if (currentToken.current !== token) return;
    if (replacedSession(error.details) && AppState.currentState === 'active') Alert.alert('Account signed in elsewhere', error.message);
    await invalidate(token, error.message);
  }, [invalidate]);
  const restore = useCallback(async () => {
    if (checking.current) return;
    checking.current = true;
    setReady(false); setProblem(null);
    try {
      const token = await SecureStore.getItemAsync(TOKEN_KEY);
      currentToken.current = token;
      if (token) {
        const { user } = await createApi(token).me();
        if (currentToken.current === token) setSession({ user, token });
      } else setSession(empty);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && currentToken.current) await rejectSession(currentToken.current, error);
      else setProblem(error instanceof Error ? error.message : 'Could not restore your session. Please retry.');
    } finally { checking.current = false; setReady(true); }
  }, [rejectSession]);
  useEffect(() => { void restore(); }, [restore]);
  // Refresh access without unmounting an in-progress receipt when the phone resumes.
  useEffect(() => {
    const refresh = () => {
      const token = currentToken.current;
      if (AppState.currentState !== 'active' || !token || checking.current) return;
      checking.current = true;
      void createApi(token).me().then(({ user }) => {
        if (currentToken.current === token) {
          setSession(previous => ({ ...previous, user }));
          setNotice(null);
        }
      }).catch(async (error: unknown) => {
        if (error instanceof ApiError && error.status === 401) await rejectSession(token, error);
        else if (currentToken.current === token) setNotice('Could not refresh store access. Check your connection before saving.');
      }).finally(() => { checking.current = false; });
    };
    const subscription = AppState.addEventListener('change', refresh);
    const timer = setInterval(refresh, 10000);
    return () => { subscription.remove(); clearInterval(timer); };
  }, [rejectSession]);
  const api = useMemo(() => createApi(session.token, error => {
    if (session.token) void rejectSession(session.token, error);
  }), [session.token, rejectSession]);
  async function signIn(identifier: string, password: string) {
    const result = await createApi(null).login({ identifier, password });
    await SecureStore.setItemAsync(TOKEN_KEY, result.token);
    currentToken.current = result.token;
    setNotice(null); setProblem(null);
    setSession({ user: result.user, token: result.token });
  }
  async function signOut() {
    if (session.token) {
      try { await api.logout(); }
      catch (error) { if (!(error instanceof ApiError && error.status === 401)) throw error; }
    }
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    currentToken.current = null;
    setSession(empty); setProblem(null); setNotice(null);
  }
  function applyAccount(account: AccountDetails) {
    if (currentToken.current !== session.token) return;
    setSession(previous => previous.user ? { ...previous, user: ownProfile(previous.user, account) } : previous);
  }
  async function endLocalSession(message: string) {
    if (session.token) await invalidate(session.token, message);
  }
  return <SessionContext.Provider value={{ ...session, ready, problem, notice, api, signIn, signOut, restore, applyAccount, endLocalSession }}>{children}</SessionContext.Provider>;
}
export function useSession() {
  const value = useContext(SessionContext);
  if (!value) throw new Error('SessionProvider is required.');
  return value;
}
