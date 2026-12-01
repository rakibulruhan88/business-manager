import * as SecureStore from 'expo-secure-store';

// Sign-in has no session to read settings with, so the last seen public store name is kept on the phone.
const KEY = 'versity.store-name';
export function rememberStoreName(name: string) { void SecureStore.setItemAsync(KEY, name).catch(() => {}); }
export function savedStoreName() { return SecureStore.getItemAsync(KEY).catch(() => null); }
