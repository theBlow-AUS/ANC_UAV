/**
 * Reference number comparisons only. These never produce an airspace clearance,
 * a safe/clear verdict, a mandatory-broadcast determination, or a go/no-go.
 */
export type AeroType = 'tower' | 'unc';
export type Tone = 'info' | 'warn';
export const NM = 1.852;
export const REFERENCE_KM: Record<AeroType, number> = { tower: 5.5, unc: 3 * NM };

export type Comparison = { tone: Tone; glyph: string; title: string; text: string; script: 'twr' | 'ctaf' | null };

export function aerodromeComparison(type: AeroType, km: number): Comparison {
  const refKm = REFERENCE_KM[type];
  const label = type === 'tower' ? '5.5 km (towered aerodrome)' : '3 NM / 5.56 km (uncontrolled aerodrome / HLS)';
  const within = km <= refKm;
  return {
    tone: within ? 'warn' : 'info',
    glyph: within ? '▲' : '●',
    title: within ? 'Within reference distance' : 'Beyond reference distance',
    text: `${km.toFixed(2)} km is ${within ? 'within' : 'beyond'} the general reference distance of ${label}. This is a number comparison only, not an airspace clearance or broadcast determination. Confirm with a CASA-verified drone safety app, current charts, NOTAMs, ERSA and your approved procedures.`,
    script: within ? (type === 'tower' ? 'twr' : 'ctaf') : null,
  };
}

/**
 * Compares a user-entered current wind speed against the user-entered aircraft wind limit.
 * Never assumes a hardcoded aircraft model limit or produces a go/no-go clearance.
 */
export function windCheckComparison(aircraftLimitMs: number, currentWindMs: number): Comparison {
  const currentKmh = (currentWindMs * 3.6).toFixed(1);
  const currentKt = (currentWindMs * 1.94384).toFixed(1);
  const limitKmh = (aircraftLimitMs * 3.6).toFixed(1);
  const over = currentWindMs > aircraftLimitMs;
  const equal = Math.abs(currentWindMs - aircraftLimitMs) < 0.001;
  return {
    tone: over || equal ? 'warn' : 'info',
    glyph: over ? '▲' : '●',
    script: null,
    title: over ? 'Above entered limit' : equal ? 'At entered limit' : 'Below entered limit',
    text: `Current wind ${currentWindMs} m/s (${currentKmh} km/h · ${currentKt} kt) compared against your entered aircraft limit of ${aircraftLimitMs} m/s (${limitKmh} km/h). Number comparison only — allow for gusts, altitude wind, and manufacturer/operator limits.`,
  };
}
