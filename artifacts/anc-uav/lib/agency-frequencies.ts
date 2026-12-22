import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { IncidentFrequency } from '../data/types';

export const AGENCY_FREQUENCIES_KEY = 'anc-uav.agency-frequencies.v1';
export const ALL_PROFILES_SCOPE = 'ALL_PROFILES';
export const MAX_AGENCY_FREQUENCIES = 100;

export const AGENCY_FREQUENCY_TYPES = [
  'fctaf',
  'ctaf',
  'air_to_air',
  'air_to_ground',
  'company',
  'uhf_cb',
  'agency_radio',
  'other',
] as const;

export type AgencyFrequencyType = (typeof AGENCY_FREQUENCY_TYPES)[number];

export const AGENCY_FREQUENCY_TYPE_LABELS: Record<AgencyFrequencyType, string> = {
  fctaf: 'FCTAF',
  ctaf: 'CTAF',
  air_to_air: 'Air to air',
  air_to_ground: 'Air to ground',
  company: 'Company',
  uhf_cb: 'UHF CB',
  agency_radio: 'Agency radio channel or talkgroup',
  other: 'Other',
};

export const AVIATION_VOICE_TYPES = new Set<AgencyFrequencyType>([
  'fctaf',
  'ctaf',
  'air_to_air',
  'air_to_ground',
  'company',
]);

export type AgencyFrequency = {
  id: string;
  name: string;
  type: AgencyFrequencyType;
  /** Stored exactly as typed — never rounded. */
  value: string;
  areaOrScope: string;
  whenToUse: string;
  sourceKind: 'user' | 'manual';
  sourceLabel: string;
  sourcePage: string;
  dateChecked: string;
  /** Operator / ReOC name, or ALL_PROFILES_SCOPE ("All profiles"). */
  operatorScope: string;
  createdAt: string;
  updatedAt: string;
};

export type AgencyFrequencyDraft = {
  name: string;
  type: AgencyFrequencyType;
  value: string;
  areaOrScope: string;
  whenToUse: string;
  sourceKind: 'user' | 'manual';
  sourceLabel: string;
  sourcePage: string;
  dateChecked: string;
  operatorScope: string;
};

export type AgencyFrequencyValidation =
  | { ok: true; value: AgencyFrequencyDraft; warning: string | null }
  | { ok: false; error: string };

type AgencyFrequenciesDoc = {
  version: 1;
  entries: AgencyFrequency[];
};

type KV = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

export type AgencyFrequencyStoreState = {
  entries: AgencyFrequency[];
  hydrated: boolean;
  storageError: string | null;
};

export function isAviationVoiceType(type: AgencyFrequencyType): boolean {
  return AVIATION_VOICE_TYPES.has(type);
}

/**
 * Checks whether a numeric MHz value sits on a standard 25 kHz VHF voice channel
 * (or 8.33 kHz spacing). Never rejects saving — returns a warning message only.
 */
export function checkUsualAviationChannel(rawValue: string): string | null {
  const num = Number(rawValue.trim());
  if (!Number.isFinite(num)) return null;
  const khz = Math.round(num * 1000);
  if (Math.abs(num * 1000 - khz) > 0.01) {
    return 'This is not a usual 25 kHz aviation voice channel. Double-check the exact figure before saving.';
  }
  if (khz % 25 !== 0) {
    return 'This is not a usual 25 kHz Australian VHF aviation channel. Double-check before saving.';
  }
  return null;
}

export function validateAviationVoiceMHz(rawValue: string): { ok: true; exact: string; warning: string | null } | { ok: false; error: string } {
  const trimmed = rawValue.trim();
  if (!trimmed) return { ok: false, error: 'Enter a frequency in MHz.' };
  if (!/^\d+(?:\.\d+)?$/.test(trimmed)) {
    return { ok: false, error: 'Enter a numeric VHF aviation frequency between 118.000 and 136.975 MHz.' };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 118 || num > 136.975) {
    return { ok: false, error: 'Aviation voice frequencies must be between 118.000 and 136.975 MHz.' };
  }
  return { ok: true, exact: trimmed, warning: checkUsualAviationChannel(trimmed) };
}

export function validateAgencyFrequencyDraft(draft: AgencyFrequencyDraft): AgencyFrequencyValidation {
  const name = draft.name.trim().slice(0, 80);
  if (!name) return { ok: false, error: 'Enter a name for this frequency or channel.' };

  const type = AGENCY_FREQUENCY_TYPES.includes(draft.type) ? draft.type : 'other';
  const rawValue = draft.value.trim().slice(0, 60);
  if (!rawValue) return { ok: false, error: 'Enter a frequency or channel.' };

  let warning: string | null = null;
  if (isAviationVoiceType(type)) {
    const check = validateAviationVoiceMHz(rawValue);
    if (!check.ok) return { ok: false, error: check.error };
    warning = check.warning;
  } else if (type === 'uhf_cb') {
    if (!/^\d{1,3}$/.test(rawValue)) {
      return { ok: false, error: 'UHF CB takes a channel number (for example 1 to 80).' };
    }
    const ch = Number.parseInt(rawValue, 10);
    if (ch < 1 || ch > 80) {
      warning = 'Standard Australian UHF CB channels are 1 to 80. Double-check this channel number.';
    }
  }

  const sourceKind = draft.sourceKind === 'manual' ? 'manual' : 'user';
  const sourceLabel = draft.sourceLabel.trim().slice(0, 100);
  const sourcePage = draft.sourcePage.trim().slice(0, 20);
  if (sourceKind === 'manual' && !sourceLabel) {
    return { ok: false, error: 'Enter the manual title for a manual-sourced frequency.' };
  }

  const operatorScope = draft.operatorScope.trim().slice(0, 80) || ALL_PROFILES_SCOPE;
  const dateChecked = draft.dateChecked.trim().slice(0, 30);

  return {
    ok: true,
    warning,
    value: {
      name,
      type,
      value: rawValue,
      areaOrScope: draft.areaOrScope.trim().slice(0, 120),
      whenToUse: draft.whenToUse.trim().slice(0, 200),
      sourceKind,
      sourceLabel,
      sourcePage,
      dateChecked,
      operatorScope,
    },
  };
}

export function formatFrequencyValue(entry: Pick<AgencyFrequency, 'type' | 'value'>): string {
  if (isAviationVoiceType(entry.type)) return `${entry.value} MHz`;
  if (entry.type === 'uhf_cb') return `UHF CB Ch ${entry.value}`;
  return entry.value;
}

export function formatFrequencySource(
  entry: Pick<AgencyFrequency, 'sourceKind' | 'sourceLabel' | 'sourcePage' | 'dateChecked'>,
): string {
  const base =
    entry.sourceKind === 'manual' && entry.sourceLabel
      ? `From ${entry.sourceLabel}${entry.sourcePage ? `, p. ${entry.sourcePage}` : ''}`
      : 'Entered by you';
  return entry.dateChecked ? `${base} · Checked ${entry.dateChecked}` : base;
}

export function formatOperatorScopeLabel(scope: string): string {
  return !scope || scope === ALL_PROFILES_SCOPE ? 'All profiles' : scope;
}

export type GroupedAgencyFrequencies = {
  activeOperator: string | null;
  activeOperatorEntries: AgencyFrequency[];
  allProfilesEntries: AgencyFrequency[];
  otherOperators: Array<{ operator: string; entries: AgencyFrequency[] }>;
};

export function groupAgencyFrequencies(
  entries: AgencyFrequency[],
  activeOperator: string | null,
): GroupedAgencyFrequencies {
  const activeNorm = activeOperator?.trim().toLowerCase() || '';
  const activeOperatorEntries: AgencyFrequency[] = [];
  const allProfilesEntries: AgencyFrequency[] = [];
  const otherMap = new Map<string, { label: string; entries: AgencyFrequency[] }>();

  for (const entry of entries) {
    const scope = entry.operatorScope?.trim() || ALL_PROFILES_SCOPE;
    if (scope === ALL_PROFILES_SCOPE) {
      allProfilesEntries.push(entry);
    } else if (activeNorm && scope.toLowerCase() === activeNorm) {
      activeOperatorEntries.push(entry);
    } else {
      const key = scope.toLowerCase();
      const bucket = otherMap.get(key) ?? { label: scope, entries: [] };
      bucket.entries.push(entry);
      otherMap.set(key, bucket);
    }
  }

  return {
    activeOperator: activeOperator?.trim() || null,
    activeOperatorEntries,
    allProfilesEntries,
    otherOperators: Array.from(otherMap.values()).map((b) => ({
      operator: b.label,
      entries: b.entries,
    })),
  };
}

export function agencyFrequencyDraftFromAssignment(
  assignment: IncidentFrequency,
  operatorScope = ALL_PROFILES_SCOPE,
): AgencyFrequencyDraft {
  return {
    name: assignment.sector ? `${assignment.incident} (${assignment.sector})` : assignment.incident,
    type: 'fctaf',
    value: assignment.frequencyMHz,
    areaOrScope: assignment.sector || '',
    whenToUse: assignment.validity || (assignment.assignedBy ? `Assigned by ${assignment.assignedBy}` : ''),
    sourceKind: 'user',
    sourceLabel: '',
    sourcePage: '',
    dateChecked: (assignment.enteredAt || new Date().toISOString()).slice(0, 10),
    operatorScope: operatorScope || ALL_PROFILES_SCOPE,
  };
}

export function sanitizeAgencyFrequency(raw: unknown): AgencyFrequency | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.name !== 'string' || typeof obj.value !== 'string') return null;
  const type = AGENCY_FREQUENCY_TYPES.includes(obj.type as AgencyFrequencyType)
    ? (obj.type as AgencyFrequencyType)
    : 'other';
  const draft: AgencyFrequencyDraft = {
    name: obj.name,
    type,
    value: obj.value,
    areaOrScope: typeof obj.areaOrScope === 'string' ? obj.areaOrScope : '',
    whenToUse: typeof obj.whenToUse === 'string' ? obj.whenToUse : '',
    sourceKind: obj.sourceKind === 'manual' ? 'manual' : 'user',
    sourceLabel: typeof obj.sourceLabel === 'string' ? obj.sourceLabel : '',
    sourcePage: typeof obj.sourcePage === 'string' ? obj.sourcePage : '',
    dateChecked: typeof obj.dateChecked === 'string' ? obj.dateChecked : '',
    operatorScope: typeof obj.operatorScope === 'string' ? obj.operatorScope : ALL_PROFILES_SCOPE,
  };
  const checked = validateAgencyFrequencyDraft(draft);
  if (!checked.ok) return null;
  const now = new Date().toISOString();
  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 80) : newAgencyFrequencyId(),
    ...checked.value,
    createdAt: typeof obj.createdAt === 'string' && obj.createdAt ? obj.createdAt : now,
    updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : now,
  };
}

export function sanitizeAgencyFrequencyList(raw: unknown): AgencyFrequency[] {
  if (!Array.isArray(raw)) return [];
  const out: AgencyFrequency[] = [];
  const seenIds = new Set<string>();
  for (const item of raw) {
    const clean = sanitizeAgencyFrequency(item);
    if (!clean) continue;
    let id = clean.id;
    while (seenIds.has(id)) id = `${clean.id}-${seenIds.size}`;
    seenIds.add(id);
    out.push({ ...clean, id });
    if (out.length >= MAX_AGENCY_FREQUENCIES) break;
  }
  return out;
}

export function newAgencyFrequencyId(): string {
  return `af-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createAgencyFrequencyStore(storage: KV) {
  let state: AgencyFrequencyStoreState = {
    entries: [],
    hydrated: false,
    storageError: null,
  };
  const subs = new Set<() => void>();
  const emit = () => subs.forEach((fn) => fn());
  let chain: Promise<unknown> = Promise.resolve();

  const ready = storage
    .getItem(AGENCY_FREQUENCIES_KEY)
    .then((raw) => {
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as Partial<AgencyFrequenciesDoc>;
          state = {
            entries: sanitizeAgencyFrequencyList(parsed?.entries),
            hydrated: true,
            storageError: null,
          };
        } catch {
          state = {
            entries: [],
            hydrated: true,
            storageError: 'Saved agency frequencies could not be read.',
          };
        }
      } else {
        state = { entries: [], hydrated: true, storageError: null };
      }
      emit();
    })
    .catch(() => {
      state = {
        entries: [],
        hydrated: true,
        storageError: 'Saved agency frequencies could not be opened on this device.',
      };
      emit();
    });

  function commit(
    mutate: (entries: AgencyFrequency[]) => AgencyFrequency[],
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    const run = chain.then(async () => {
      await ready;
      const next = mutate(state.entries).slice(0, MAX_AGENCY_FREQUENCIES);
      const doc: AgencyFrequenciesDoc = { version: 1, entries: next };
      try {
        await storage.setItem(AGENCY_FREQUENCIES_KEY, JSON.stringify(doc));
        state = { entries: next, hydrated: true, storageError: null };
        emit();
        return { ok: true as const };
      } catch {
        const error = 'Agency frequencies could not be saved to device storage.';
        state = { ...state, storageError: error };
        emit();
        return { ok: false as const, error };
      }
    });
    chain = run.then(() => undefined, () => undefined);
    return run;
  }

  return {
    ready,
    get: () => state,
    subscribe: (fn: () => void) => {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
    add(draft: AgencyFrequencyDraft) {
      const checked = validateAgencyFrequencyDraft(draft);
      if (!checked.ok) return Promise.resolve({ ok: false as const, error: checked.error });
      const now = new Date().toISOString();
      const entry: AgencyFrequency = {
        id: newAgencyFrequencyId(),
        ...checked.value,
        createdAt: now,
        updatedAt: now,
      };
      return commit((entries) => [...entries, entry]);
    },
    update(id: string, draft: AgencyFrequencyDraft) {
      const checked = validateAgencyFrequencyDraft(draft);
      if (!checked.ok) return Promise.resolve({ ok: false as const, error: checked.error });
      const now = new Date().toISOString();
      return commit((entries) =>
        entries.map((item) =>
          item.id === id ? { ...item, ...checked.value, updatedAt: now } : item,
        ),
      );
    },
    duplicate(id: string) {
      const now = new Date().toISOString();
      return commit((entries) => {
        const idx = entries.findIndex((item) => item.id === id);
        if (idx < 0) return entries;
        const source = entries[idx];
        const copy: AgencyFrequency = {
          ...source,
          id: newAgencyFrequencyId(),
          name: `${source.name} (copy)`.slice(0, 80),
          createdAt: now,
          updatedAt: now,
        };
        const next = [...entries];
        next.splice(idx + 1, 0, copy);
        return next;
      });
    },
    move(id: string, direction: 'up' | 'down') {
      return commit((entries) => {
        const idx = entries.findIndex((item) => item.id === id);
        const target = direction === 'up' ? idx - 1 : idx + 1;
        if (idx < 0 || target < 0 || target >= entries.length) return entries;
        const next = [...entries];
        const [item] = next.splice(idx, 1);
        next.splice(target, 0, item);
        return next;
      });
    },
    remove(id: string) {
      return commit((entries) => entries.filter((item) => item.id !== id));
    },
    importEntries(incoming: AgencyFrequency[]) {
      const clean = sanitizeAgencyFrequencyList(incoming);
      if (!clean.length) return Promise.resolve({ ok: true as const });
      return commit((existing) => {
        const out = [...existing];
        for (const item of clean) {
          const dup = out.some(
            (e) =>
              e.name.toLowerCase() === item.name.toLowerCase() &&
              e.type === item.type &&
              e.value.toLowerCase() === item.value.toLowerCase() &&
              e.operatorScope.toLowerCase() === item.operatorScope.toLowerCase(),
          );
          if (!dup) {
            out.push({ ...item, id: newAgencyFrequencyId() });
          }
        }
        return out;
      });
    },
  };
}

export const agencyFrequencyStore = createAgencyFrequencyStore(AsyncStorage);

export function useAgencyFrequencies(): AgencyFrequencyStoreState {
  return useSyncExternalStore(
    agencyFrequencyStore.subscribe,
    agencyFrequencyStore.get,
    agencyFrequencyStore.get,
  );
}
