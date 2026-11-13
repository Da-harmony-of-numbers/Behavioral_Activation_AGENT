import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { Credentials } from './client';

const KEY = 'ba-prototype-session';

export async function readSession(): Promise<Credentials | null> {
  const value =
    Platform.OS === 'web'
      ? typeof window !== 'undefined'
        ? window.sessionStorage.getItem(KEY)
        : null
      : await SecureStore.getItemAsync(KEY);
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return typeof parsed.session_id === 'string' && typeof parsed.access_token === 'string'
      ? parsed
      : null;
  } catch {
    return null;
  }
}

export async function saveSession(value: Credentials) {
  const encoded = JSON.stringify(value);
  if (Platform.OS === 'web') window.sessionStorage.setItem(KEY, encoded);
  else await SecureStore.setItemAsync(KEY, encoded);
}
