import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

export type Contact = { id: string; name: string; number: string };
export type ThemeMode = 'auto' | 'day' | 'night';
export type TextScale = 1 | 1.15 | 1.3;
export type DistanceUnit = 'km' | 'nm';
export type Crew = 'solo' | 'multi';
export type OperatingSource = 'recreational' | 'demo' | 'reoc';
export type ViewMode = 'simple' | 'full';
export type UiState = {
  theme: ThemeMode;
  text: TextScale;
  unit: DistanceUnit;
  crew: Crew;
  contacts: Contact[];
  operatingSource: OperatingSource;
  operatingSourceExplicit: boolean;
  hideDemo: boolean;
  starterNoticeDismissed: boolean;
  introSeen: boolean;
  viewMode: ViewMode;
  viewModeExplicit: boolean;
  existingInstall: boolean;
  hydrated: boolean;
  storageError: string | null;
};

const KEY = 'anc-uav.ui.v1';

/**
 * Resolve Simple vs Full view:
 * - Once the user picks a view explicitly, keep it.
 * - Existing installs (had saved UI settings before viewMode existed, or have saved profiles) start in Full.
 * - Brand-new installs on Recreational start in Simple.
 * - Demo and My ReOC start in Full.
 */
export function resolveViewMode(params: {
  savedViewMode: ViewMode;
  savedViewModeExplicit: boolean;
  operatingSource: OperatingSource;
  existingInstall: boolean;
  hasSavedProfiles: boolean;
}): ViewMode {
  if (params.savedViewModeExplicit) return params.savedViewMode;
  if (params.existingInstall || params.hasSavedProfiles) return 'full';
  return params.operatingSource === 'recreational' ? 'simple' : 'full';
}

/** Dial string: optional leading +, digits and single spaces, 3 to 15 digits. */
export function cleanDialString(input: string): string | null {
  const trimmed = input.trim();
  if (!/^\+?[0-9 ]+$/.test(trimmed)) return null;
  const digits = trimmed.replace(/\s/g, '');
  const count = digits.replace('+', '').length;
  if (count < 3 || count > 15) return null;
  return digits;
}

export function isEmergencyDialString(input: string): boolean {
  return cleanDialString(input)?.replace(/\D/g, '') === '000';
}

function sanitizeContacts(input: unknown): Contact[] {
  const list = Array.isArray(input) ? input : [];
  const user = list
    .filter((c): c is Contact => !!c && typeof c === 'object' && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.number === 'string')
    .filter((c) => c.id !== '000' && cleanDialString(c.number) !== null && !isEmergencyDialString(c.number) && c.name.trim().length > 0)
    .slice(0, 30)
    .map((c) => ({ id: c.id, name: c.name.trim().slice(0, 60), number: c.number.trim().slice(0, 24) }));
  return user;
}

function sanitize(raw: unknown): Partial<UiState> {
  if (!raw || typeof raw !== 'object') return {};
  const r = raw as Record<string, unknown>;
  const out: Partial<UiState> = {};
  if (r.theme === 'auto' || r.theme === 'day' || r.theme === 'night') out.theme = r.theme;
  if (r.text === 1 || r.text === 1.15 || r.text === 1.3) out.text = r.text;
  if (r.unit === 'km' || r.unit === 'nm') out.unit = r.unit;
  if (r.crew === 'solo' || r.crew === 'multi') out.crew = r.crew;
  if ('contacts' in r) out.contacts = sanitizeContacts(r.contacts);
  if (r.operatingSource === 'recreational' || r.operatingSource === 'demo' || r.operatingSource === 'reoc') {
    out.operatingSource = r.operatingSource;
  }
  if (typeof r.operatingSourceExplicit === 'boolean') out.operatingSourceExplicit = r.operatingSourceExplicit;
  if (typeof r.hideDemo === 'boolean') out.hideDemo = r.hideDemo;
  if (typeof r.starterNoticeDismissed === 'boolean') out.starterNoticeDismissed = r.starterNoticeDismissed;
  if (typeof r.introSeen === 'boolean') out.introSeen = r.introSeen;
  if (r.viewMode === 'simple' || r.viewMode === 'full') out.viewMode = r.viewMode;
  if (typeof r.viewModeExplicit === 'boolean') out.viewModeExplicit = r.viewModeExplicit;
  if (typeof r.existingInstall === 'boolean') {
    out.existingInstall = r.existingInstall;
  } else if (!('viewModeExplicit' in r)) {
    // Saved doc from an older release before Simple/Full existed => existing install (starts in Full)
    out.existingInstall = true;
  }
  return out;
}

let state: UiState = {
  theme: 'auto',
  text: 1,
  unit: 'km',
  crew: 'solo',
  contacts: [],
  operatingSource: 'recreational',
  operatingSourceExplicit: false,
  hideDemo: false,
  starterNoticeDismissed: false,
  introSeen: false,
  viewMode: 'simple',
  viewModeExplicit: false,
  existingInstall: false,
  hydrated: false,
  storageError: null,
};
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
let pending: Partial<UiState> = {};
let writeChain: Promise<void> = Promise.resolve();

function persisted() {
  const {
    theme,
    text,
    unit,
    crew,
    contacts,
    operatingSource,
    operatingSourceExplicit,
    hideDemo,
    starterNoticeDismissed,
    introSeen,
    viewMode,
    viewModeExplicit,
    existingInstall,
  } = state;
  return JSON.stringify({
    theme,
    text,
    unit,
    crew,
    contacts: contacts.filter((c) => !isEmergencyDialString(c.number)),
    operatingSource,
    operatingSourceExplicit,
    hideDemo,
    starterNoticeDismissed,
    introSeen,
    viewMode,
    viewModeExplicit,
    existingInstall,
  });
}

function persist() {
  const snapshot = persisted();
  writeChain = writeChain
    .then(() => AsyncStorage.setItem(KEY, snapshot))
    .then(() => {
      if (state.storageError) { state = { ...state, storageError: null }; emit(); }
    })
    .catch(() => {
      state = { ...state, storageError: 'Display and contact preferences could not be saved to this device. They apply until the app closes.' };
      emit();
    });
}

export const uiReady = AsyncStorage.getItem(KEY)
  .then((raw) => {
    const parsed = raw ? JSON.parse(raw) : null;
    const loaded = sanitize(parsed);
    state = { ...state, ...loaded, ...pending, hydrated: true };
    const hadLegacyEmergency = Array.isArray(parsed?.contacts) && parsed.contacts.some((c: unknown) =>
      !!c && typeof c === 'object' && typeof (c as Contact).number === 'string' && isEmergencyDialString((c as Contact).number));
    if (Object.keys(pending).length > 0 || hadLegacyEmergency) persist();
    pending = {};
    emit();
  })
  .catch(() => {
    state = {
      ...state,
      ...pending,
      hydrated: true,
      storageError: 'Saved preferences could not be read. Using default display settings for this session.',
    };
    pending = {};
    emit();
  });

export function setUi(patch: Partial<Omit<UiState, 'hydrated' | 'storageError'>>) {
  const next = 'contacts' in patch ? { ...patch, contacts: sanitizeContacts(patch.contacts) } : patch;
  if (!state.hydrated) pending = { ...pending, ...next };
  state = { ...state, ...next };
  emit();
  if (state.hydrated) persist();
}

export function getUi(): UiState { return state; }

export function useUiState(): UiState {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, getUi, getUi);
}

export const useUiStore = useUiState;
