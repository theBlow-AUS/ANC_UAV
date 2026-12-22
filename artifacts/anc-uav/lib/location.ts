import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { formatCoordinate } from './geo';

export type PositionSource = 'gps' | 'map' | 'typed';

export type SharedPosition = {
  latitude: number;
  longitude: number;
  source: PositionSource;
  accuracyM: number | null;
  capturedAt: string;
  label?: string;
};

/** Positions older than 10 minutes are marked old and never relabelled as current. */
export const POSITION_STALE_MS = 10 * 60 * 1000;

export function getPositionAgeMs(position: Pick<SharedPosition, 'capturedAt'>, nowMs = Date.now()): number | null {
  const ts = Date.parse(position.capturedAt);
  if (!Number.isFinite(ts)) return null;
  return Math.max(0, nowMs - ts);
}

export function isPositionOld(position: Pick<SharedPosition, 'capturedAt'>, nowMs = Date.now()): boolean {
  const age = getPositionAgeMs(position, nowMs);
  return age === null || age >= POSITION_STALE_MS;
}

export function formatPositionSourceLabel(source: PositionSource): string {
  if (source === 'gps') return 'GPS';
  if (source === 'map') return 'Map';
  return 'Typed';
}

export function formatPositionAge(position: Pick<SharedPosition, 'capturedAt'>, nowMs = Date.now()): string {
  const ageMs = getPositionAgeMs(position, nowMs);
  if (ageMs === null) return 'Time unknown (old)';
  const mins = Math.floor(ageMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 10) return `${mins} min ago`;
  if (mins < 60) return `Old · ${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  return `Old · ${hrs} hr ${mins % 60} min ago`;
}

export function formatPositionSummary(position: SharedPosition, nowMs = Date.now()) {
  const old = isPositionOld(position, nowMs);
  const sourceLabel = formatPositionSourceLabel(position.source);
  const coordsLabel = `${formatCoordinate(position.latitude)}, ${formatCoordinate(position.longitude)}`;
  const accuracyLabel =
    position.source === 'gps'
      ? position.accuracyM === null
        ? 'Accuracy not reported'
        : `±${Math.round(position.accuracyM)} m`
      : null;
  const ageLabel = formatPositionAge(position, nowMs);
  return {
    old,
    sourceLabel,
    coordsLabel,
    accuracyLabel,
    ageLabel,
    timeIso: position.capturedAt,
  };
}

export type GpsRequestResult =
  | { ok: true; position: SharedPosition }
  | { ok: false; error: string; blockedInSettings: boolean };

/**
 * Shared one-time GPS request. Called only after an explicit user tap — never on launch or in background.
 */
export async function requestOneTimeGpsPosition(): Promise<GpsRequestResult> {
  try {
    if (Platform.OS === 'web') {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        return {
          ok: false,
          error: 'Location is unavailable in this browser. Tap the map or enter coordinates manually.',
          blockedInSettings: false,
        };
      }
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        });
      });
      return {
        ok: true,
        position: {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          source: 'gps',
          accuracyM: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
          capturedAt: new Date(position.timestamp || Date.now()).toISOString(),
        },
      };
    }

    const existing = await Location.getForegroundPermissionsAsync();
    const current = existing.granted ? existing : await Location.requestForegroundPermissionsAsync();
    if (!current.granted) {
      return {
        ok: false,
        error: current.canAskAgain
          ? 'Location permission was not granted. You can still tap the map or enter coordinates manually.'
          : 'Location permission is blocked. Open device settings to enable it, or enter coordinates manually.',
        blockedInSettings: !current.canAskAgain,
      };
    }

    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });
    return {
      ok: true,
      position: {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        source: 'gps',
        accuracyM: position.coords.accuracy ?? null,
        capturedAt: new Date(position.timestamp || Date.now()).toISOString(),
      },
    };
  } catch {
    return {
      ok: false,
      error: 'The device could not provide a GPS fix. Tap the map or enter coordinates manually.',
      blockedInSettings: false,
    };
  }
}
