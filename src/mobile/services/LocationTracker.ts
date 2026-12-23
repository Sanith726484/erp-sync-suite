import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { ErpClientManager } from '../../api';

export class LocationTracker {
  private static intervalId: any = null;
  private static currentUser: string | null = null;

  public static async requestPermissions(): Promise<boolean> {
    try {
      const { status: fgStatus } = await Location.requestForegroundPermissionsAsync();
      if (fgStatus !== 'granted') {
        return false;
      }
      
      // Foreground permission is all check-in and the periodic JS tracker need. Requesting background
      // permission sends Android users to a system Settings screen and blocks check-in until they return.
      return true;
    } catch (err) {
      console.error('[LocationTracker] Permission request error:', err);
      return false;
    }
  }

  public static startTracking(user: string, intervalSeconds: number = 900): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
    
    this.currentUser = user;
    void this.trackNow(); // Initial immediate log

    this.intervalId = setInterval(() => {
      void this.trackNow();
    }, intervalSeconds * 1000);
  }

  public static stopTracking(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    this.currentUser = null;
  }

  public static isTrackingActive(): boolean {
    return this.intervalId !== null;
  }

  public static async getCurrentPosition(): Promise<{ latitude: number; longitude: number } | null> {
    try {
      const servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!servicesEnabled) {
        console.warn('[LocationTracker] Location services are disabled.');
        return null;
      }

      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      return { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
    } catch (err) {
      console.error('[LocationTracker] Failed to get current position:', err);
      // No fresh fix (indoors, emulator, slow GPS): fall back to the last known position.
      try {
        const last = await Location.getLastKnownPositionAsync();
        if (last) return { latitude: last.coords.latitude, longitude: last.coords.longitude };
      } catch {}
      return null;
    }
  }

  /**
   * Live position updates while the caller is interested (e.g. the Map tab is open).
   * Foreground permission only. Returns an unsubscribe function that is safe to call
   * before the watch has actually started.
   */
  public static watchPosition(
    onPosition: (pos: { latitude: number; longitude: number }) => void,
    distanceIntervalMeters: number = 25
  ): () => void {
    let subscription: Location.LocationSubscription | null = null;
    let stopped = false;

    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted' || stopped) return;
        const sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, distanceInterval: distanceIntervalMeters, timeInterval: 10000 },
          loc => onPosition({ latitude: loc.coords.latitude, longitude: loc.coords.longitude })
        );
        if (stopped) sub.remove();
        else subscription = sub;
      } catch (err) {
        console.error('[LocationTracker] watchPosition failed:', err);
      }
    })();

    return () => {
      stopped = true;
      subscription?.remove();
      subscription = null;
    };
  }

  public static async trackNow(): Promise<{ latitude: number; longitude: number } | null> {
    if (!this.currentUser) return null;
    const pos = await this.getCurrentPosition();
    if (!pos) return null;

    const client = ErpClientManager.getClient();
    await client.saveGpsLocation(pos.latitude, pos.longitude, this.currentUser);

    return pos;
  }
}
