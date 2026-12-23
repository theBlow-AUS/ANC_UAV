import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { getLocalDateIso } from './local-date';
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
  /** Optional multi-operation assignment (e.g. ['VLOS', 'EVLOS']). When absent, [operationType] applies. */
  operationTypes?: OperationType[];
  /** Optional manual section heading kept visually separate from exactWording on flying screens. */
  heading?: string;
  exactWording: string;
  document: string;
  version: string;
  page: string;
  dateConfirmed: string;
  confirmed: boolean;
  /** Set when carried over from an earlier profile version until re-confirmed. */
  carriedFromVersion?: string;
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

function normalizeOperationTypes(primary: OperationType, list?: readonly OperationType[]): OperationType[] | undefined {
  if (!Array.isArray(list) || list.length === 0) return undefined;
  const unique = Array.from(new Set(list.filter(isOperationType)));
  if (unique.length === 0) return undefined;
  if (unique.length === 1 && unique[0] === primary) return undefined;
  return unique;
}

export function entryAppliesToOperation(entry: Pick<FlightProcedureEntry, 'operationType' | 'operationTypes'>, operationType: OperationType): boolean {
  if (entry.operationTypes && entry.operationTypes.length > 0) {
    return entry.operationTypes.includes(operationType);
  }
  return entry.operationType === operationType;
}

export function validateProcedureInput(input: FlightProcedureInput): { ok: true; value: FlightProcedureInput } | { ok: false; error: string } {
  const profileId = input.profileId.trim();
  const versionId = input.versionId.trim();
  const exactWording = input.exactWording.trim();
  const heading = typeof input.heading === 'string' ? input.heading.trim().slice(0, 140) : '';
  const document = input.document.trim();
  const version = input.version.trim();
  const page = input.page.trim();
  const dateConfirmed = input.dateConfirmed.trim();
  const carriedFromVersion = typeof input.carriedFromVersion === 'string' ? input.carriedFromVersion.trim().slice(0, 40) : '';

  if (!profileId || !versionId) return { ok: false, error: 'Select a profile and version first.' };
  if (!isSituation(input.situation)) return { ok: false, error: 'Choose a valid situation.' };
  if (!isOperationType(input.operationType)) return { ok: false, error: 'Choose VLOS, EVLOS, or BVLOS.' };
  if (!exactWording) return { ok: false, error: 'Enter the exact wording from your manual.' };
  if (exactWording.length > 4000) return { ok: false, error: 'Procedure wording must be 4,000 characters or fewer.' };
  if (input.confirmed && !document) return { ok: false, error: 'Enter the source document title before confirming.' };

  const operationTypes = normalizeOperationTypes(input.operationType, input.operationTypes);

  return {
    ok: true,
    value: {
      profileId,
      versionId,
      situation: input.situation,
      operationType: input.operationType,
      ...(operationTypes ? { operationTypes } : {}),
      ...(heading ? { heading } : {}),
      exactWording,
      document: document.slice(0, 120),
      version: version.slice(0, 40),
      page: page.slice(0, 80),
      dateConfirmed: input.confirmed ? (dateConfirmed || getLocalDateIso()).slice(0, 40) : '',
      confirmed: Boolean(input.confirmed),
      ...(carriedFromVersion && !input.confirmed ? { carriedFromVersion } : {}),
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
  const carriedFromVersion =
    typeof r.carriedFromVersion === 'string' && r.carriedFromVersion.trim()
      ? r.carriedFromVersion.trim().slice(0, 40)
      : undefined;
  const heading =
    typeof r.heading === 'string' && r.heading.trim()
      ? r.heading.trim().slice(0, 140)
      : undefined;
  const operationTypes = Array.isArray(r.operationTypes)
    ? normalizeOperationTypes(r.operationType, r.operationTypes as OperationType[])
    : undefined;
  return {
    id: r.id.trim(),
    profileId: r.profileId.trim(),
    versionId: r.versionId.trim(),
    situation: r.situation,
    operationType: r.operationType,
    ...(operationTypes ? { operationTypes } : {}),
    ...(heading ? { heading } : {}),
    exactWording: r.exactWording.trim().slice(0, 4000),
    document: typeof r.document === 'string' ? r.document.trim().slice(0, 120) : '',
    version: typeof r.version === 'string' ? r.version.trim().slice(0, 40) : '',
    page: typeof r.page === 'string' ? r.page.trim().slice(0, 80) : '',
    dateConfirmed: typeof r.dateConfirmed === 'string' ? r.dateConfirmed.trim().slice(0, 40) : '',
    confirmed: r.confirmed,
    ...(carriedFromVersion ? { carriedFromVersion } : {}),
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
      entryAppliesToOperation(e, operationType) &&
      (!situation || e.situation === situation),
  );
}

export function formatProcedureSource(entry: FlightProcedureEntry): string {
  const cleanPage = entry.page.trim();
  const pagePart = !cleanPage
    ? ''
    : /^(?:section:|p\.\s*)/i.test(cleanPage)
      ? cleanPage
      : `p. ${cleanPage}`;
  const opsLabel =
    entry.operationTypes && entry.operationTypes.length > 0
      ? entry.operationTypes.join('/')
      : entry.operationType;
  const parts = [
    entry.document || 'Operator manual',
    entry.version ? `v${entry.version.replace(/^(?:version|ver\.?|rev\.?|v)\s*/i, '')}` : '',
    pagePart,
    opsLabel,
    entry.dateConfirmed ? `confirmed ${entry.dateConfirmed}` : '',
  ].filter(Boolean);
  return parts.join(' · ');
}

export type TrafficProcedureItem = {
  id: string;
  heading: string;
  /** Optional manual section heading rendered visually separate above actionText. */
  procedureTitle?: string;
  actionText: string;
  sourceLine: string;
};

export type TrafficScript = {
  heading: string;
  template: string;
  sourceLabel: string;
  isSample: boolean;
  /** Script's own editable blank fields; empty for confirmed manual wording (never alter confirmed manual text). */
  fields: ReadonlyArray<readonly [string, string]>;
  build: (values: Record<string, string>) => string;
};

export type ResolvedTrafficContent = {
  loading: boolean;
  storageReadFailed: boolean;
  heading: string;
  /** Optional manual section heading rendered visually separate above actionText so it never looks like a step. */
  procedureTitle?: string;
  actionText: string;
  notRecordedFromManual: boolean;
  sourceLine: string;
  secondaryLabel: string | null;
  demoBanner: string | null;
  extraCrewedProcedures: TrafficProcedureItem[];
  otherProcedures: TrafficProcedureItem[];
  script: TrafficScript | null;
  linkToCommsInstead: boolean;
};

const DEMO_SCRIPT_FIELDS: ReadonlyArray<readonly [string, string]> = [
  ['LOCATION', 'Location'],
  ['CALLSIGN', 'Your callsign'],
  ['HEIGHT', 'Height (ft AGL)'],
];

function buildDemoTrafficScript(values: Record<string, string>): string {
  const loc = values.LOCATION?.trim() || '[Location]';
  const cs = values.CALLSIGN?.trim() || '[Your callsign]';
  const ht = values.HEIGHT?.trim() || '[Height (ft AGL)]';
  return `ALL STATIONS ${loc}, UNMANNED AIRCRAFT ${cs}, ${ht} FEET AGL, MOVING CLEAR AND LANDING, ${loc}.`;
}

/** Resolve Traffic screen wording strictly by active source — never mixes sources, never falls back silently. */
export function resolveTrafficContent(params: {
  source: OperatingSource;
  activeProfile: { profile: OperatingProfile; version: ProfileVersion } | null;
  entries: readonly FlightProcedureEntry[];
  operationType?: OperationType;
  hydrated?: boolean;
  readBlocked?: boolean;
}): ResolvedTrafficContent {
  const { source, activeProfile, entries, hydrated = true, readBlocked = false } = params;

  if (source === 'recreational') {
    return {
      loading: false,
      storageReadFailed: false,
      heading: 'Crewed aircraft nearby',
      actionText: CASA_BASICS.crewedAircraftNearby,
      notRecordedFromManual: false,
      sourceLine: `CASA general rule · ${CASA_BASICS.label}`,
      secondaryLabel: CASA_BASICS.recreationalRadioNote,
      demoBanner: null,
      extraCrewedProcedures: [],
      otherProcedures: [],
      script: null,
      linkToCommsInstead: true,
    };
  }

  if (source === 'demo') {
    const demoCrewed = DEMO_PROCEDURES.find((p) => p.title.toLowerCase().includes('crewed')) ?? DEMO_PROCEDURES[0];
    const demoOthers: TrafficProcedureItem[] = DEMO_PROCEDURES.filter((p) => p !== demoCrewed).map((p, idx) => ({
      id: `demo-other-${idx}`,
      heading: p.title,
      actionText: p.body,
      sourceLine: `${DEMO_OPERATOR} · ${DEMO_BANNER_TEXT}`,
    }));
    return {
      loading: false,
      storageReadFailed: false,
      heading: 'Crewed aircraft nearby',
      actionText: demoCrewed.body,
      notRecordedFromManual: false,
      sourceLine: `${DEMO_OPERATOR} · ${DEMO_BANNER_TEXT}`,
      secondaryLabel: null,
      demoBanner: DEMO_BANNER_TEXT,
      extraCrewedProcedures: [],
      otherProcedures: demoOthers,
      script: {
        heading: 'Traffic avoidance script',
        template: buildDemoTrafficScript({}),
        sourceLabel: `Sample wording, not from your manual · ${DEMO_BANNER_TEXT}`,
        isSample: true,
        fields: DEMO_SCRIPT_FIELDS,
        build: buildDemoTrafficScript,
      },
      linkToCommsInstead: false,
    };
  }

  // My ReOC profile — wait for saved procedures before deciding what is recorded
  if (!hydrated) {
    return {
      loading: true,
      storageReadFailed: false,
      heading: 'Crewed aircraft nearby',
      actionText: '',
      notRecordedFromManual: false,
      sourceLine: 'Loading saved procedures…',
      secondaryLabel: null,
      demoBanner: null,
      extraCrewedProcedures: [],
      otherProcedures: [],
      script: null,
      linkToCommsInstead: false,
    };
  }

  const sampleTraffic = SAMPLE_RADIO_SCRIPTS.find((s) => s.id === 'air') ?? SAMPLE_RADIO_SCRIPTS[0];
  const sampleTrafficFields: ReadonlyArray<readonly [string, string]> = sampleTraffic
    ? sampleTraffic.fields.map(([k, label]) => [k, k === 'cs' ? 'Crewed aircraft callsign' : label] as const)
    : [];
  const buildSampleTraffic = (values: Record<string, string>) =>
    sampleTraffic
      ? sampleTraffic.build(
          Object.fromEntries(sampleTrafficFields.map(([k, label]) => [k, values[k]?.trim() || `[${label}]`])),
        )
      : buildDemoTrafficScript(values);

  const sampleScriptObj: TrafficScript = {
    heading: 'Traffic avoidance script',
    template: buildSampleTraffic({}),
    sourceLabel: 'Sample wording, not from your manual',
    isSample: true,
    fields: sampleTrafficFields,
    build: buildSampleTraffic,
  };

  // Storage failure must NEVER look like "Not recorded from your manual"
  if (readBlocked) {
    return {
      loading: false,
      storageReadFailed: true,
      heading: 'Crewed aircraft nearby',
      actionText: CASA_BASICS.crewedAircraftNearby,
      notRecordedFromManual: false,
      sourceLine: 'Saved procedures could not be read — showing CASA general rule',
      secondaryLabel: 'CASA general rule',
      demoBanner: null,
      extraCrewedProcedures: [],
      otherProcedures: [],
      script: sampleScriptObj,
      linkToCommsInstead: false,
    };
  }

  const opType = params.operationType ?? (activeProfile ? inferProfileOperationType(activeProfile.profile, activeProfile.version) : 'VLOS');
  const confirmedCrewedList = activeProfile
    ? confirmedProceduresForVersion(entries, activeProfile.profile.id, activeProfile.version.id, opType, 'crewed_aircraft_nearby')
    : [];
  const confirmedScript = activeProfile
    ? confirmedProceduresForVersion(entries, activeProfile.profile.id, activeProfile.version.id, opType, 'traffic_avoidance_script')[0] ?? null
    : null;
  const confirmedOthers: TrafficProcedureItem[] = activeProfile
    ? confirmedProceduresForVersion(entries, activeProfile.profile.id, activeProfile.version.id, opType)
        .filter((e) => e.situation === 'loss_of_comms' || e.situation === 'fly_away_lost_link')
        .map((e) => ({
          id: e.id,
          heading: `${PROCEDURE_SITUATION_LABELS[e.situation]} (${opType})`,
          ...(e.heading ? { procedureTitle: e.heading } : {}),
          actionText: e.exactWording,
          sourceLine: `${activeProfile.profile.reoc} · ${formatProcedureSource(e)}`,
        }))
    : [];

  // Never alter confirmed manual wording — no fill-in fields for confirmed manual scripts
  const script: TrafficScript = confirmedScript
    ? {
        heading: 'Traffic avoidance script',
        template: confirmedScript.exactWording,
        sourceLabel: `Confirmed from manual · ${formatProcedureSource(confirmedScript)}`,
        isSample: false,
        fields: [],
        build: () => confirmedScript.exactWording,
      }
    : sampleScriptObj;

  if (confirmedCrewedList.length > 0) {
    const [primary, ...rest] = confirmedCrewedList;
    return {
      loading: false,
      storageReadFailed: false,
      heading: `Crewed aircraft nearby (${opType})`,
      ...(primary.heading ? { procedureTitle: primary.heading } : {}),
      actionText: primary.exactWording,
      notRecordedFromManual: false,
      sourceLine: `${activeProfile!.profile.reoc} · ${formatProcedureSource(primary)}`,
      secondaryLabel: null,
      demoBanner: null,
      extraCrewedProcedures: rest.map((entry) => ({
        id: entry.id,
        heading: `Crewed aircraft nearby (${opType})`,
        ...(entry.heading ? { procedureTitle: entry.heading } : {}),
        actionText: entry.exactWording,
        sourceLine: `${activeProfile!.profile.reoc} · ${formatProcedureSource(entry)}`,
      })),
      otherProcedures: confirmedOthers,
      script,
      linkToCommsInstead: false,
    };
  }

  return {
    loading: false,
    storageReadFailed: false,
    heading: 'Crewed aircraft nearby',
    actionText: CASA_BASICS.crewedAircraftNearby,
    notRecordedFromManual: true,
    sourceLine: activeProfile
      ? `Not recorded from your manual (${activeProfile.profile.reoc} · v${activeProfile.version.label} · ${opType}) — showing CASA general rule`
      : 'No ReOC profile in use — showing CASA general rule',
    secondaryLabel: 'CASA general rule',
    demoBanner: null,
    extraCrewedProcedures: [],
    otherProcedures: confirmedOthers,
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
    async update(id: string, input: FlightProcedureInput): Promise<{ ok: true; resetToUnconfirmed: boolean } | { ok: false; error: string }> {
      await ready;
      if (state.readBlocked) return { ok: false, error: state.storageError ?? 'Procedures storage is blocked.' };
      const existing = state.entries.find((e) => e.id === id);
      if (!existing) return { ok: false, error: 'Procedure entry not found.' };
      const v = validateProcedureInput(input);
      if (!v.ok) return v;

      // Any substantive change resets confirmation so confirming is always a separate, deliberate step
      const existingOps = (existing.operationTypes ?? [existing.operationType]).join(',');
      const nextOps = (v.value.operationTypes ?? [v.value.operationType]).join(',');
      const changedSubstantively =
        existing.exactWording !== v.value.exactWording ||
        (existing.heading ?? '') !== (v.value.heading ?? '') ||
        existing.situation !== v.value.situation ||
        existing.operationType !== v.value.operationType ||
        existingOps !== nextOps ||
        existing.document !== v.value.document ||
        existing.version !== v.value.version ||
        existing.page !== v.value.page;

      const resetToUnconfirmed = changedSubstantively && (existing.confirmed || v.value.confirmed);
      const nextConfirmed = changedSubstantively ? false : v.value.confirmed;
      const nextDateConfirmed = nextConfirmed ? v.value.dateConfirmed || existing.dateConfirmed || getLocalDateIso() : '';

      const now = new Date().toISOString();
      const next = state.entries.map((e) => {
        if (e.id !== id) return e;
        const updated: FlightProcedureEntry = {
          ...e,
          ...v.value,
          confirmed: nextConfirmed,
          dateConfirmed: nextDateConfirmed,
          updatedAt: now,
        };
        if (nextConfirmed) delete updated.carriedFromVersion;
        return updated;
      });
      const res = await save(next);
      return res.ok ? { ok: true, resetToUnconfirmed } : res;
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
      const next = state.entries.map((e) => {
        if (e.id !== id) return e;
        const updated: FlightProcedureEntry = {
          ...e,
          confirmed,
          dateConfirmed: confirmed ? now.slice(0, 10) : '',
          updatedAt: now,
        };
        if (confirmed) delete updated.carriedFromVersion;
        return updated;
      });
      return save(next);
    },
    async move(id: string, direction: 'up' | 'down'): Promise<{ ok: true } | { ok: false; error: string }> {
      await ready;
      if (state.readBlocked) return { ok: false, error: state.storageError ?? 'Procedures storage is blocked.' };
      const idx = state.entries.findIndex((e) => e.id === id);
      if (idx < 0) return { ok: false, error: 'Procedure entry not found.' };
      const entry = state.entries[idx];
      // Find nearest sibling in the same profileVersion + situation + operationType so moving up/down is predictable
      const sameGroupIndices: number[] = [];
      state.entries.forEach((e, i) => {
        if (
          e.profileId === entry.profileId &&
          e.versionId === entry.versionId &&
          e.situation === entry.situation &&
          e.operationType === entry.operationType
        ) {
          sameGroupIndices.push(i);
        }
      });
      const posInGroup = sameGroupIndices.indexOf(idx);
      const targetPos = direction === 'up' ? posInGroup - 1 : posInGroup + 1;
      if (targetPos < 0 || targetPos >= sameGroupIndices.length) return { ok: true };
      const swapIdx = sameGroupIndices[targetPos];
      const next = [...state.entries];
      const tmp = next[idx];
      next[idx] = next[swapIdx];
      next[swapIdx] = tmp;
      return save(next);
    },
    async remove(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
      await ready;
      if (state.readBlocked) return { ok: false, error: state.storageError ?? 'Procedures storage is blocked.' };
      return save(state.entries.filter((e) => e.id !== id));
    },
    /**
     * Carry selected procedures to a new profile version as UNCONFIRMED drafts.
     * Keeps each entry's original document, document version, and page; clears dateConfirmed;
     * records carriedFromVersion so the user must check against the current manual and confirm deliberately.
     */
    async carryOver(selectedIds: readonly string[], newVersionId: string, sourceVersionLabel: string): Promise<{ ok: true; count: number } | { ok: false; error: string }> {
      await ready;
      if (state.readBlocked) return { ok: false, error: state.storageError ?? 'Procedures storage is blocked.' };
      const wanted = new Set(selectedIds);
      const sourceEntries = state.entries.filter((e) => wanted.has(e.id));
      if (!sourceEntries.length) return { ok: true, count: 0 };
      if (state.entries.length + sourceEntries.length > MAX_FLIGHT_PROCEDURES) {
        return { ok: false, error: `Carrying over ${sourceEntries.length} procedures would exceed the ${MAX_FLIGHT_PROCEDURES}-entry limit.` };
      }
      const now = new Date().toISOString();
      const fromLabel = sourceVersionLabel.trim() || 'previous';
      const copies: FlightProcedureEntry[] = sourceEntries.map((e, idx) => ({
        ...e,
        id: `proc-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        versionId: newVersionId,
        document: e.document,
        version: e.version,
        page: e.page,
        confirmed: false,
        dateConfirmed: '',
        carriedFromVersion: fromLabel,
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
