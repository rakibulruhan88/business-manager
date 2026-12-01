import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';

// Ignore stale completions when a search, session or screen changes.
// keepData leaves the last result on screen while the same data reloads on focus or refresh; a failed reload still replaces it.
export function useLoad<T>(load: () => Promise<T>, { keepData = false }: { keepData?: boolean } = {}) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ data?: T; error?: string; status?: number; loading: boolean }>({ loading: true });
  useFocusEffect(useCallback(() => {
    let current = true;
    setState(previous => keepData && previous.data !== undefined ? { data: previous.data, loading: true } : { loading: true });
    load().then(data => { if (current) setState({ data, loading: false }); })
      .catch((error: unknown) => {
        if (current) setState({
          error: error instanceof Error ? error.message : 'Could not load this screen. Please retry.',
          status: typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number' ? error.status : undefined,
          loading: false,
        });
      });
    return () => { current = false; };
  }, [load, attempt, keepData]));
  const retry = useCallback(() => setAttempt(n => n + 1), []);
  return { ...state, retry };
}
// Shows the pull spinner only for a reload the user asked for, not for focus reloads.
export function usePullRefresh(loading: boolean, retry: () => void) {
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => { if (!loading) setRefreshing(false); }, [loading]);
  const onRefresh = useCallback(() => { setRefreshing(true); retry(); }, [retry]);
  return { refreshing, onRefresh };
}
