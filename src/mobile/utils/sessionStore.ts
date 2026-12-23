import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// Native only: credentials live in the OS keystore so the app can silently re-login after a restart.
// Web keeps using the browser session, so nothing is stored there.
const KEY = 'erp_saved_session';

export interface SavedSession {
  host: string;
  username: string;
  password: string;
}

export async function saveSession(session: SavedSession): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await SecureStore.setItemAsync(KEY, JSON.stringify(session));
  } catch (err) {
    console.warn('Could not save session:', err);
  }
}

export async function loadSession(): Promise<SavedSession | null> {
  if (Platform.OS === 'web') return null;
  try {
    const raw = await SecureStore.getItemAsync(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    return s?.host && s?.username && s?.password ? s : null;
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await SecureStore.deleteItemAsync(KEY);
  } catch {
    /* nothing stored */
  }
}
