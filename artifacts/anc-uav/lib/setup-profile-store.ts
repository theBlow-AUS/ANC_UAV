import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { AgencyFrequencyType } from './agency-frequencies';
import type { ProcedureSituation } from './flight-procedures';
import { blankProfileDraft, type ProfileDraft } from './operating-profiles';

export const SETUP_PROFILE_DRAFT_KEY = 'anc-uav.setup-profile-draft.v1';

export type SetupStep = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type SetupContactItem = { id: string; nameOrRole: string; number: string; whenToUse: string };
export type SetupFreqItem = { id: string; name: string; type: AgencyFrequencyType; value: string; whenToUse: string };
export type SetupProcItem = { id: string; situation: ProcedureSituation; exactWording: string; page: string; confirmed: boolean };

export type SetupProfileSession = {
  version: 1;
  step: SetupStep;
  draft: ProfileDraft;
  contacts: SetupContactItem[];
  freqs: SetupFreqItem[];
  procs: SetupProcItem[];
  updatedAt: string;
};

export type SetupProfileStoreState = {
  session: SetupProfileSession | null;
  hydrated: boolean;
  readBlocked: boolean;
  storageError: string | null;
};

type KvLike = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem?(key: string): Promise<void>;
};

export function createInitialSetupSession(): SetupProfileSession {
  return {
    version: 1,
    step: 1,
    draft: blankProfileDraft(),
    contacts: [],
    freqs: [],
    procs: [],
    updatedAt: new Date().toISOString(),
  };
}

export function parseSetupSession(raw: string): { ok: true; session: SetupProfileSession } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Saved setup draft could not be read (invalid JSON). Existing data was kept untouched.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Saved setup draft has an unexpected format. Existing data was kept untouched.' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.version !== 1 || typeof obj.step !== 'number' || obj.step < 1 || obj.step > 8) {
    return { ok: false, error: 'Saved setup draft uses an unsupported format. Existing data was kept untouched.' };
  }
  const base = createInitialSetupSession();
  return {
    ok: true,
    session: {
      ...base,
      step: obj.step as SetupStep,
      draft:
        obj.draft && typeof obj.draft === 'object'
          ? { ...base.draft, ...(obj.draft as Partial<ProfileDraft>) }
          : base.draft,
      contacts: Array.isArray(obj.contacts) ? (obj.contacts as SetupContactItem[]) : [],
      freqs: Array.isArray(obj.freqs) ? (obj.freqs as SetupFreqItem[]) : [],
      procs: Array.isArray(obj.procs) ? (obj.procs as SetupProcItem[]) : [],
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : base.updatedAt,
    },
  };
}

export function createSetupProfileStore(kv: KvLike = AsyncStorage) {
  let state: SetupProfileStoreState = {
    session: null,
    hydrated: false,
    readBlocked: false,
    storageError: null,
  };
  const subs = new Set<() => void>();
  const emit = () => subs.forEach((fn) => fn());

  async function load(): Promise<void> {
    try {
      const raw = await kv.getItem(SETUP_PROFILE_DRAFT_KEY);
      if (raw === null || raw === '') {
        state = { session: null, hydrated: true, readBlocked: false, storageError: null };
        emit();
        return;
      }
      const parsed = parseSetupSession(raw);
      if (!parsed.ok) {
        state = { session: null, hydrated: true, readBlocked: true, storageError: parsed.error };
        emit();
        return;
      }
      state = { session: parsed.session, hydrated: true, readBlocked: false, storageError: null };
      emit();
    } catch {
      state = {
        session: null,
        hydrated: true,
        readBlocked: true,
        storageError: 'Saved setup draft could not be read from this device. Writes are blocked so existing data is preserved.',
      };
      emit();
    }
  }

  const ready = load();

  async function save(next: SetupProfileSession | null): Promise<{ ok: true } | { ok: false; error: string }> {
    await ready;
    if (state.readBlocked) {
      return { ok: false, error: state.storageError ?? 'Setup draft storage is blocked.' };
    }
    try {
      if (next === null) {
        if (kv.removeItem) await kv.removeItem(SETUP_PROFILE_DRAFT_KEY);
        else await kv.setItem(SETUP_PROFILE_DRAFT_KEY, '');
        state = { session: null, hydrated: true, readBlocked: false, storageError: null };
        emit();
        return { ok: true };
      }
      const payload: SetupProfileSession = { ...next, updatedAt: new Date().toISOString() };
      await kv.setItem(SETUP_PROFILE_DRAFT_KEY, JSON.stringify(payload));
      state = { session: payload, hydrated: true, readBlocked: false, storageError: null };
      emit();
      return { ok: true };
    } catch {
      const error = 'Could not save setup progress on this device.';
      state = { ...state, storageError: error };
      emit();
      return { ok: false, error };
    }
  }

  return {
    ready,
    get: () => state,
    subscribe(fn: () => void) {
      subs.add(fn);
      return () => { subs.delete(fn); };
    },
    reload: () => load(),
    save,
    clear: () => save(null),
  };
}

export const setupProfileStore = createSetupProfileStore();

export function useSetupProfileStore(): SetupProfileStoreState {
  return useSyncExternalStore(setupProfileStore.subscribe, setupProfileStore.get, setupProfileStore.get);
}
