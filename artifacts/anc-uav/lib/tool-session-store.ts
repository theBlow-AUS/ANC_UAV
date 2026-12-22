import { useSyncExternalStore } from 'react';
import type { DistanceUnit } from './ui-store';

export type CommsTabMode = 'scripts' | 'frequencies';
export type AeroType = 'tower' | 'unc';

export type ToolSessionState = {
  notamInput: string;
  metInput: string;
  distanceInput: string;
  distanceUnit: DistanceUnit;
  coordALat: string;
  coordALon: string;
  coordBLat: string;
  coordBLon: string;
  coordDestName: string;
  coordOriginLabel: string | null;
  aerodromeType: AeroType;
  aerodromeUnit: DistanceUnit;
  aerodromeInput: string;
  windLimit: string;
  windCurrent: string;
  commsTab: CommsTabMode;
  commsScriptId: string | null;
};

const INITIAL_STATE: ToolSessionState = {
  notamInput: '',
  metInput: '',
  distanceInput: '5.5',
  distanceUnit: 'km',
  coordALat: '',
  coordALon: '',
  coordBLat: '',
  coordBLon: '',
  coordDestName: '',
  coordOriginLabel: '',
  aerodromeType: 'tower',
  aerodromeUnit: 'km',
  aerodromeInput: '',
  windLimit: '',
  windCurrent: '',
  commsTab: 'frequencies',
  commsScriptId: null,
};

/**
 * In-memory session store for Tools and Comms UI state.
 * Entries survive leaving a screen and returning during the same app session,
 * and are never persisted to AsyncStorage (NOTAM/MET text stays in memory only).
 */
export function createToolSessionStore(initial: Partial<ToolSessionState> = {}) {
  let state: ToolSessionState = { ...INITIAL_STATE, ...initial };
  const subs = new Set<() => void>();
  const emit = () => subs.forEach((fn) => fn());

  return {
    get: (): ToolSessionState => state,
    subscribe(fn: () => void) {
      subs.add(fn);
      return () => { subs.delete(fn); };
    },
    patch(update: Partial<ToolSessionState>) {
      let changed = false;
      for (const k of Object.keys(update) as (keyof ToolSessionState)[]) {
        if (state[k] !== update[k]) {
          changed = true;
          break;
        }
      }
      if (!changed) return;
      state = { ...state, ...update };
      emit();
    },
    reset() {
      state = { ...INITIAL_STATE };
      emit();
    },
  };
}

export const toolSessionStore = createToolSessionStore();

export function useToolSession(): ToolSessionState {
  return useSyncExternalStore(toolSessionStore.subscribe, toolSessionStore.get, toolSessionStore.get);
}
