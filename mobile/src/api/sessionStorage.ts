import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { API_URL, type Credentials } from './client';
import { persistence } from '../storage/persistence';

const LEGACY_KEY = 'ba-prototype-session';
const KEY = `ba-session-${Array.from(API_URL, (char) => char.charCodeAt(0).toString(16)).join('')}`;

export async function readSession(): Promise<Credentials | null> {
  const value =
    Platform.OS === 'web'
      ? typeof window !== 'undefined'
        ? ((await persistence.read<string>(KEY)) ?? window.sessionStorage.getItem(LEGACY_KEY))
        : null
      : ((await SecureStore.getItemAsync(KEY)) ?? (await SecureStore.getItemAsync(LEGACY_KEY)));
  if (!value) return null;
  let parsed: Credentials;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  if (typeof parsed?.session_id !== 'string' || typeof parsed?.access_token !== 'string')
    return null;
  await saveSession(parsed);
  return parsed;
}

export async function saveSession(value: Credentials) {
  const encoded = JSON.stringify(value);
  if (Platform.OS === 'web') {
    await persistence.write(KEY, encoded);
    window.sessionStorage.removeItem(LEGACY_KEY);
  } else await SecureStore.setItemAsync(KEY, encoded);
}
