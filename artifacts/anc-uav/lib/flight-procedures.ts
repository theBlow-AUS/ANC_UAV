import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { CASA_BASICS } from '../data/casa-basics';
import { DEMO_BANNER_TEXT, DEMO_OPERATOR, DEMO_PROCEDURES } from '../data/demo-reoc';
import { SAMPLE_RADIO_SCRIPTS } from '../data/general-reference';
import type { OperatingProfile, ProfileVersion } from './operating-profiles';
import type { OperatingSource } from './ui-store';

export const FLIGHT_PROCEDURES_KEY = 'anc-uav.flight-procedures.v1';
export const MAX_FLIGHT_PROCEDURES = 200;

export type ProcedureSituation =
  | 'crewed_aircraft_nearby'
  | 'loss_of_comms'
  | 'fly_away_lost_link'
  | 'traffic_avoidance_script'
  | 'other_radio_script';

export type OperationType = 'VLOS' | 'EVLOS' | 'BVLOS';

export const PROCEDURE_SITUATION_LABELS: Record<ProcedureSituation, string> = {
  crewed_aircraft_nearby: 'Crewed aircraft nearby',
  loss_of_comms: 'Loss of communications',
  fly_away_lost_link: 'Fly-away or lost link',
  traffic_avoidance_script: 'Traffic avoidance script',
  other_radio_script: 'Other radio script',
};

export const OPERATION_TYPES: readonly OperationType[] = ['VLOS', 'EVLOS', 'BVLOS'];

export type FlightProcedureEntry = {
  id: string;
  profileId: string;
  versionId: string;
  situation: ProcedureSituation;
  operationType: OperationType;
  exactWording: string;
  document: string;
  version: string;
  page: string;
  dateConfirmed: string;
  confirmed: boolean;
  createdAt: string;
  updatedAt: string;
};

export type FlightProcedureInput = Omit<FlightProcedureEntry, 'id' | 'createdAt' | 'updatedAt'>;

export type FlightProceduresDoc = {
  version: 1;
  entries: FlightProcedureEntry[];
};

export type FlightProceduresState = {
  entries: FlightProcedureEntry[];
  hydrated: boolean;
  readBlocked: boolean;
  storageError: string | null;
};

type KvLike = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

function isSituation(v: unknown): v is ProcedureSituation {
  return (
    v === 'crewed_aircraft_nearby' ||
    v === 'loss_of_comms' ||
    v === 'fly_away_lost_link' ||
    v === 'traffic_avoidance_script' ||
    v === 'other_radio_script'
  );
}

function isOperationType(v: unknown): v is OperationType {
  return v === 'VLOS' || v === 'EVLOS' || v === 'BVLOS';
}

export function validateProcedureInput(input: FlightProcedureInput): { ok: true; value: FlightProcedureInput } | { ok: false; error: string } {
  const profileId = input.profileId.trim();
  const versionId = input.versionId.trim();
  const exactWording = input.exactWording.trim();
  const document = input.document.trim();
  const version = input.version.trim();
  const page = input.page.trim();
  const dateConfirmed = input.dateConfirmed.trim();

  if (!profileId || !versionId) return { ok: false, error: 'Select a profile and version first.' };
  if (!isSituation(input.situation)) return { ok: false, error: 'Choose a valid situation.' };
  if (!isOperationType(input.operationType)) return { ok: false, error: 'Choose VLOS, EVLOS, or BVLOS.' };
  if (!exactWording) return { ok: false, error: 'Enter the exact wording from your manual.' };
  if (exactWording.length > 4000) return { ok: false, error: 'Procedure wording must be 4,000 characters or fewer.' };
  if (input.confirmed && !document) return { ok: false, error: 'Enter the source document title before confirming.' };

  return {
    ok: true,
    value: {
      profileId,
      versionId,
      situation: input.situation,
      operationType: input.operationType,
      exactWording,
      document: document.slice(0, 120),
      version: version.slice(0, 40),
      page: page.slice(0, 40),
      dateConfirmed: (dateConfirmed || (input.confirmed ? new Date().toISOString().slice(0, 10) : '')).slice(0, 40),
      confirmed: Boolean(input.confirmed),
    },
  };
}

function sanitizeStoredEntry(raw: unknown): FlightProcedureEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (
    typeof r.id !== 'string' || !r.id.trim() ||
    typeof r.profileId !== 'string' || !r.profileId.trim() ||
    typeof r.versionId !== 'string' || !r.versionId.trim() ||
    !isSituation(r.situation) ||
    !isOperationType(r.operationType) ||
    typeof r.exactWording !== 'string' || !r.exactWording.trim() ||
    typeof r.confirmed !== 'boolean'
  ) {
    return null;
  }
  const now = new Date().toISOString();
  return {
    id: r.id.trim(),
    profileId: r.profileId.trim(),
    versionId: r.versionId.trim(),
    situation: r.situation,
    operationType: r.operationType,
    exactWording: r.exactWording.trim().slice(0, 4000),
    document: typeof r.document === 'string' ? r.document.trim().slice(0, 120) : '',
    version: typeof r.version === 'string' ? r.version.trim().slice(0, 40) : '',
    page: typeof r.page === 'string' ? r.page.trim().slice(0, 40) : '',
    dateConfirmed: typeof r.dateConfirmed === 'string' ? r.dateConfirmed.trim().slice(0, 40) : '',
    confirmed: r.confirmed,
    createdAt: typeof r.createdAt === 'string' && r.createdAt ? r.createdAt : now,
    updatedAt: typeof r.updatedAt === 'string' && r.updatedAt ? r.updatedAt : now,
  };
}

export function parseStoredProcedures(raw: string): { ok: true; entries: FlightProcedureEntry[] } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Saved procedures could not be read (invalid JSON). Original data was kept untouched.' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Saved procedures have an unexpected format. Original data was kept untouched.' };
  }
  const doc = parsed as Record<string, unknown>;
  if (doc.version !== 1 || !Array.isArray(doc.entries)) {
    return { ok: false, error: 'Saved procedures use an unsupported format. Original data was kept untouched.' };
  }
  if (doc.entries.length > MAX_FLIGHT_PROCEDURES) {
    return { ok: false, error: `Saved procedures exceed the ${MAX_FLIGHT_PROCEDURES}-entry limit. Original data was kept untouched.` };
  }
  const entries: FlightProcedureEntry[] = [];
  for (const item of doc.entries) {
    const clean = sanitizeStoredEntry(item);
    if (!clean) {
      return { ok: false, error: 'One or more saved procedure entries are invalid. Writes are blocked so original data is not overwritten.' };
    }
    entries.push(clean);
  }
  return { ok: true, entries };
}

/** Infer VLOS / EVLOS / BVLOS from a profile or version. */
export function inferProfileOperationType(profile?: OperatingProfile | null, version?: ProfileVersion | null): OperationType {
  if (version?.operationType === 'BVLOS') return 'BVLOS';
  if (version?.operationType === 'EVLOS') return 'EVLOS';
  if (version?.operationType === 'VLOS') return 'VLOS';
  const hay = `${profile?.name ?? ''} ${version?.manual ?? ''} ${version?.label ?? ''} ${version?.customOperation ?? ''}`.toUpperCase();
  if (/\bBVLOS\b/.test(hay)) return 'BVLOS';
  if (/\bEVLOS\b/.test(hay)) return 'EVLOS';
  return 'VLOS';
}

/** Returns ONLY confirmed procedures for the exact profile, version, and operation type (VLOS/EVLOS/BVLOS). */
export function confirmedProceduresForVersion(
  entries: readonly FlightProcedureEntry[],
  profileId: string | null | undefined,
  versionId: string | null | undefined,
  operationType: OperationType,
  situation?: ProcedureSituation,
): FlightProcedureEntry[] {
  if (!profileId || !versionId) return [];
  return entries.filter(
    (e) =>
      e.confirmed &&
      e.profileId === profileId &&
      e.versionId === versionId &&
      e.operationType === operationType &&
      (!situation || e.situation === situation),
  );
}

export function formatProcedureSource(entry: FlightProcedureEntry): string {
  const parts = [
    entry.document || 'Operator manual',
    entry.version ? `v${entry.version}` : '',
    entry.page ? `p. ${entry.page}` : '',
    entry.operationType,
    entry.dateConfirmed ? `confirmed ${entry.dateConfirmed}` : '',
  ].filter(Boolean);
  return parts.join(' · ');
}

export type ResolvedTrafficContent = {
  heading: string;
  actionText: string;
  notRecordedFromManual: boolean;
  sourceLine: string;
  secondaryLabel: string | null;
  demoBanner: string | null;
  script: {
    heading: string;
    template: string;
    sourceLabel: string;
    isSample: boolean;
  } | null;
  linkToCommsInstead: boolean;
};

const DEMO_TRAFFIC_SCRIPT_TEMPLATE =
  'ALL STATIONS [LOCATION], UNMANNED AIRCRAFT [CALLSIGN], [HEIGHT] FEET AGL, MOVING CLEAR AND LANDING, [LOCATION].';

/** Resolve Traffic screen wording strictly by active source — never mixes sources, never falls back silently. */
export function resolveTrafficContent(params: {
  source: OperatingSource;
  activeProfile: { profile: OperatingProfile; version: ProfileVersion } | null;
  entries: readonly FlightProcedureEntry[];
  operationType?: OperationType;
}): ResolvedTrafficContent {
  const { source, activeProfile, entries } = params;

  if (source === 'recreational') {
    return {
      heading: 'Crewed aircraft nearby',
      actionText: CASA_BASICS.crewedAircraftNearby,
      notRecordedFromManual: false,
      sourceLine: `CASA general rule · ${CASA_BASICS.label}`,
      secondaryLabel: CASA_BASICS.recreationalRadioNote,
      demoBanner: null,
      script: null,
      linkToCommsInstead: true,
    };
  }

  if (source === 'demo') {
    const demoCrewed = DEMO_PROCEDURES.find((p) => p.title.toLowerCase().includes('crewed')) ?? DEMO_PROCEDURES[0];
    return {
      heading: 'Crewed aircraft nearby',
      actionText: demoCrewed.body,
      notRecordedFromManual: false,
      sourceLine: `${DEMO_OPERATOR} · ${DEMO_BANNER_TEXT}`,
      secondaryLabel: null,
      demoBanner: DEMO_BANNER_TEXT,
      script: {
        heading: 'Traffic avoidance script',
        template: DEMO_TRAFFIC_SCRIPT_TEMPLATE,
        sourceLabel: `Sample wording, not from your manual · ${DEMO_BANNER_TEXT}`,
        isSample: true,
      },
      linkToCommsInstead: false,
    };
  }

  // My ReOC profile
  const opType = params.operationType ?? (activeProfile ? inferProfileOperationType(activeProfile.profile, activeProfile.version) : 'VLOS');
  const confirmedCrewed = activeProfile
    ? confirmedProceduresForVersion(entries, activeProfile.profile.id, activeProfile.version.id, opType, 'crewed_aircraft_nearby')[0] ?? null
    : null;
  const confirmedScript = activeProfile
    ? confirmedProceduresForVersion(entries, activeProfile.profile.id, activeProfile.version.id, opType, 'traffic_avoidance_script')[0] ?? null
    : null;
  const sampleTraffic = SAMPLE_RADIO_SCRIPTS.find((s) => s.id === 'air') ?? SAMPLE_RADIO_SCRIPTS[0];

  const script = confirmedScript
    ? {
        heading: 'Traffic avoidance script',
        template: confirmedScript.exactWording,
        sourceLabel: `Confirmed from manual · ${formatProcedureSource(confirmedScript)}`,
        isSample: false,
      }
    : {
        heading: 'Traffic avoidance script',
        template: sampleTraffic
          ? sampleTraffic.build(Object.fromEntries(sampleTraffic.fields.map(([k, label]) => [k, `[${label}]`])))
          : DEMO_TRAFFIC_SCRIPT_TEMPLATE,
        sourceLabel: 'Sample wording, not from your manual',
        isSample: true,
      };

  if (confirmedCrewed) {
    return {
      heading: `Crewed aircraft nearby (${opType})`,
      actionText: confirmedCrewed.exactWording,
      notRecordedFromManual: false,
      sourceLine: `${activeProfile!.profile.reoc} · ${formatProcedureSource(confirmedCrewed)}`,
      secondaryLabel: null,
      demoBanner: null,
      script,
      linkToCommsInstead: false,
    };
  }

  return {
    heading: 'Crewed aircraft nearby',
    actionText: CASA_BASICS.crewedAircraftNearby,
    notRecordedFromManual: true,
    sourceLine: activeProfile
      ? `Not recorded from your manual (${activeProfile.profile.reoc} · v${activeProfile.version.label} · ${opType}) — showing CASA general rule`
      : 'No ReOC profile in use — showing CASA general rule',
    secondaryLabel: 'CASA general rule',
    demoBanner: null,
    script,
    linkToCommsInstead: false,
  };
}

export function createFlightProcedureStore(kv: KvLike = AsyncStorage) {
  let state: FlightProceduresState = {
    entries: [],
    hydrated: false,
    readBlocked: false,
    storageError: null,
  };
  const subs = new Set<() => void>();
  const emit = () => subs.forEach((fn) => fn());

  async function load(): Promise<void> {
    try {
      const raw = await kv.getItem(FLIGHT_PROCEDURES_KEY);
      if (raw === null) {
        state = { entries: [], hydrated: true, readBlocked: false, storageError: null };
        emit();
        return;
      }
      const parsed = parseStoredProcedures(raw);
      if (!parsed.ok) {
        state = { entries: [], hydrated: true, readBlocked: true, storageError: parsed.error };
        emit();
        return;
      }
      state = { entries: parsed.entries, hydrated: true, readBlocked: false, storageError: null };
      emit();
    } catch {
      state = {
        entries: [],
        hydrated: true,
        readBlocked: true,
        storageError: 'Saved procedures could not be read from this device. Writes are blocked so existing data is not overwritten.',
      };
      emit();
    }
  }

  const ready = load();

  async function save(next: FlightProcedureEntry[]): Promise<{ ok: true } | { ok: false; error: string }> {
    if (state.readBlocked) {
      return { ok: false, error: state.storageError ?? 'Saved procedures could not be loaded. Reload before saving.' };
    }
    if (next.length > MAX_FLIGHT_PROCEDURES) {
      return { ok: false, error: `Maximum of ${MAX_FLIGHT_PROCEDURES} procedures reached. Remove an entry before adding another.` };
    }
    const payload: FlightProceduresDoc = { version: 1, entries: next };
    try {
      await kv.setItem(FLIGHT_PROCEDURES_KEY, JSON.stringify(payload));
      state = { ...state, entries: next, storageError: null };
      emit();
      return { ok: true };
    } catch {
      const error = 'Procedures could not be saved to this device.';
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
    async add(input: FlightProcedureInput): Promise<{ ok: true; entry: FlightProcedureEntry } | { ok: false; error: string }> {
      await ready;
      if (state.readBlocked) return { ok: false, error: state.storageError ?? 'Procedures storage is blocked.' };
      const v = validateProcedureInput(input);
      if (!v.ok) return v;
      if (state.entries.length >= MAX_FLIGHT_PROCEDURES) {
        return { ok: false, error: `Maximum of ${MAX_FLIGHT_PROCEDURES} procedures reached.` };
      }
      const now = new Date().toISOString();
      const entry: FlightProcedureEntry = {
        ...v.value,
        id: `proc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        createdAt: now,
        updatedAt: now,
      };
      const saved = await save([...state.entries, entry]);
      return saved.ok ? { ok: true, entry } : saved;
    },
    async update(id: string, input: FlightProcedureInput): Promise<{ ok: true } | { ok: false; error: string }> {
      await ready;
      if (state.readBlocked) return { ok: false, error: state.storageError ?? 'Procedures storage is blocked.' };
      const v = validateProcedureInput(input);
      if (!v.ok) return v;
      const now = new Date().toISOString();
      const next = state.entries.map((e) => (e.id === id ? { ...e, ...v.value, updatedAt: now } : e));
      return save(next);
    },
    async setConfirmed(id: string, confirmed: boolean): Promise<{ ok: true } | { ok: false; error: string }> {
      await ready;
      if (state.readBlocked) return { ok: false, error: state.storageError ?? 'Procedures storage is blocked.' };
      const target = state.entries.find((e) => e.id === id);
      if (!target) return { ok: false, error: 'Procedure entry not found.' };
      if (confirmed && !target.document.trim()) {
        return { ok: false, error: 'Add the source document title before confirming this procedure.' };
      }
      const now = new Date().toISOString();
      const next = state.entries.map((e) =>
        e.id === id
          ? {
              ...e,
              confirmed,
              dateConfirmed: confirmed ? e.dateConfirmed || now.slice(0, 10) : e.dateConfirmed,
              updatedAt: now,
            }
          : e,
      );
      return save(next);
    },
    async remove(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
      await ready;
      if (state.readBlocked) return { ok: false, error: state.storageError ?? 'Procedures storage is blocked.' };
      return save(state.entries.filter((e) => e.id !== id));
    },
    async carryOver(selectedIds: readonly string[], newVersionId: string, newVersionLabel: string): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
      await ready;
      if (state.readBlocked) return { ok: false, error: state.storageError ?? 'Procedures storage is blocked.' };
      const wanted = new Set(selectedIds);
      const sourceEntries = state.entries.filter((e) => wanted.has(e.id));
      if (!sourceEntries.length) return { ok: true, count: 0 };
      if (state.entries.length + sourceEntries.length > MAX_FLIGHT_PROCEDURES) {
        return { ok: false, error: `Carrying over ${sourceEntries.length} procedures would exceed the ${MAX_FLIGHT_PROCEDURES}-entry limit.` };
      }
      const now = new Date().toISOString();
      const copies: FlightProcedureEntry[] = sourceEntries.map((e, idx) => ({
        ...e,
        id: `proc-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        versionId: newVersionId,
        version: newVersionLabel || e.version,
        dateConfirmed: now.slice(0, 10),
        createdAt: now,
        updatedAt: now,
      }));
      const saved = await save([...state.entries, ...copies]);
      return saved.ok ? { ok: true, count: copies.length } : saved;
    },
  };
}

export const flightProcedureStore = createFlightProcedureStore();

export function useFlightProcedures(): FlightProceduresState {
  return useSyncExternalStore(flightProcedureStore.subscribe, flightProcedureStore.get, flightProcedureStore.get);
}
