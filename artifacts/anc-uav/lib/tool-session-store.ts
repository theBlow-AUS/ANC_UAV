import { useSyncExternalStore } from 'react';
import type { AeroType } from './airspace';

/**
 * Session-only in-memory store for tool inputs so entries survive leaving a tool screen
 * and returning in the same session. Never persisted to disk (NOTAM/MET text stays in memory only).
 */
export type ToolSessionState = {
  notamInput: string;
  metInput: string;
  distanceInput: string;
  distanceUnit: 'km' | 'nm';
  coordALat: string;
  coordALon: string;
  coordBLat: string;
  coordBLon: string;
  coordOriginLabel: string | null;
  aerodromeType: AeroType;
  aerodromeInput: string;
  windLimit: string;
  windCurrent: string;
};

const INITIAL_STATE: ToolSessionState = {
  notamInput: '',
  metInput: '',
  distanceInput: '',
  distanceUnit: 'km',
  coordALat: '',
  coordALon: '',
  coordBLat: '',
  coordBLon: '',
  coordOriginLabel: null,
  aerodromeType: 'tower',
  aerodromeInput: '',
  windLimit: '',
  windCurrent: '',
};

export function createToolSessionStore() {
  let state: ToolSessionState = { ...INITIAL_STATE };
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((fn) => fn());

  return {
    get: () => state,
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    patch(update: Partial<ToolSessionState>) {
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
  return useSyncExternalStore(
    toolSessionStore.subscribe,
    toolSessionStore.get,
    toolSessionStore.get,
  );
}
