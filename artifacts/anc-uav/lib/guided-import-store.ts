import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import type { ExtractedManualPage } from '../data/types';
import type { OperationType } from './flight-procedures';

export const GUIDED_IMPORT_KEY = 'anc-uav.guided-import.v1';
const INLINE_PAGES_CHAR_BUDGET = 250_000;
const POSITIONAL_SUGGESTION_ID = /^sug-(?:proc|freq)-\d+$/;

export type GuidedImportStep = 1 | 2 | 3 | 4 | 5 | 6;
export type ManualOwnershipClass = 'own_operator' | 'other_operator' | 'template' | 'guidance';
export type FigureDecisionMode = 'use' | 'edit' | 'blank';
export type ReviewGroupKey = 'people' | 'contacts' | 'frequencies' | 'approvals' | 'requirements' | 'procedures';

export type ConfirmedProcedureDecision = {
  confirmed: boolean;
  /** Kept for backwards compatibility with older saved progress. */
  operationType?: OperationType;
  /** Multi-operation assignment (VLOS, EVLOS, BVLOS). */
  operationTypes?: OperationType[];
  /** Optional user-edited wording (editing always resets confirmed to false). */
  editedWording?: string;
  /** Second deliberate confirmation required when mayBeIncomplete is true. */
  incompleteChecked?: boolean;
};

export type GuidedImportProgress = {
  version: 1;
  step: GuidedImportStep;
  documentId: string | null;
  fileName: string;
  mimeType: string;
  /** Preserved across restarts so additional parts of >200-page PDFs can be read. */
  localUri?: string | null;
  fileSize?: number | null;
  /** Native file URI when extractedPages are offloaded from AsyncStorage. */
  pagesFileUri?: string | null;
  rightsConfirmed: boolean;
  rightsNote: string;
  /** Document set tracking for >200-page PDFs split into page ranges. */
  documentSetId: string | null;
  documentSetLabel: string;
  pageRangesAdded: Array<{ startPage: number; endPage: number; pageCount: number }>;
  totalPdfPages: number | null;
  /** Extracted pages persisted so restarting the app keeps full progress without re-reading. */
  extractedPages: ExtractedManualPage[];
  extractionMethod: 'pdf' | 'text' | 'docx' | null;
  /** Step 3 basics */
  operatorName: string;
  reocLabel: string;
  manualTitle: string;
  manualVersion: string;
  manualDate: string;
  ownership: ManualOwnershipClass | null;
  /** Step 4 figures (one-by-one: use, edit, or blank; no bulk accept) */
  operationScope: OperationType;
  profileName: string;
  figureDecisions: Record<'maxHeightM' | 'peopleM' | 'verticalFt' | 'horizontalM', { mode: FigureDecisionMode; value: string } | undefined>;
  selectedAircraftIds: string[];
  /** Step 5 group-by-group review decisions */
  activeGroup: ReviewGroupKey;
  skippedGroups: ReviewGroupKey[];
  acceptedPeopleIds: string[];
  acceptedContactIds: string[];
  acceptedFrequencyIds: string[];
  acceptedApprovalIds: string[];
  acceptedRequirementIds: string[];
  confirmedProcedures: Record<string, ConfirmedProcedureDecision>;
  /** Step 6 result */
  savedProfileVersionId: string | null;
  savedSummary: string[];
  missingSummary: string[];
  updatedAt: string;
};

export type GuidedImportState = {
  progress: GuidedImportProgress | null;
  hydrated: boolean;
  readBlocked: boolean;
  storageError: string | null;
};

type KvLike = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem?(key: string): Promise<void>;
};

export function createInitialGuidedImportProgress(): GuidedImportProgress {
  return {
    version: 1,
    step: 1,
    documentId: null,
    fileName: '',
    mimeType: '',
    localUri: null,
    fileSize: null,
    pagesFileUri: null,
    rightsConfirmed: false,
    rightsNote: 'Operator-supplied copy stored offline on this device.',
    documentSetId: null,
    documentSetLabel: '',
    pageRangesAdded: [],
    totalPdfPages: null,
    extractedPages: [],
    extractionMethod: null,
    operatorName: '',
    reocLabel: '',
    manualTitle: '',
    manualVersion: '',
    manualDate: '',
    ownership: null,
    operationScope: 'VLOS',
    profileName: '',
    figureDecisions: {
      maxHeightM: undefined,
      peopleM: undefined,
      verticalFt: undefined,
      horizontalM: undefined,
    },
    selectedAircraftIds: [],
    activeGroup: 'people',
    skippedGroups: [],
    acceptedPeopleIds: [],
    acceptedContactIds: [],
    acceptedFrequencyIds: [],
    acceptedApprovalIds: [],
    acceptedRequirementIds: [],
    confirmedProcedures: {},
    savedProfileVersionId: null,
    savedSummary: [],
    missingSummary: [],
    updatedAt: new Date().toISOString(),
  };
}

/** True when the user has unsaved review choices on the current manual (A1). */
export function hasUnsavedReviewDecisions(progress: GuidedImportProgress): boolean {
  if (!progress.fileName && !progress.documentId) return false;
  if (progress.step === 6 && progress.savedSummary.length > 0) return false;
  const anyFigure = Object.values(progress.figureDecisions).some((d) => d !== undefined);
  const anyProc = Object.values(progress.confirmedProcedures).some((d) => d.confirmed || Boolean(d.editedWording));
  return Boolean(
    progress.ownership !== null ||
      anyFigure ||
      progress.selectedAircraftIds.length > 0 ||
      progress.acceptedPeopleIds.length > 0 ||
      progress.acceptedContactIds.length > 0 ||
      progress.acceptedFrequencyIds.length > 0 ||
      progress.acceptedApprovalIds.length > 0 ||
      progress.acceptedRequirementIds.length > 0 ||
      anyProc,
  );
}

/** Only "My operator's manual" may fill a profile, ReOC record, or flight procedure. */
export function canFillOperatorStores(ownership: ManualOwnershipClass | null): boolean {
  return ownership === 'own_operator';
}

export function parseGuidedImportProgress(raw: string): { ok: true; progress: GuidedImportProgress } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Saved import progress could not be read (invalid JSON). Existing data was kept untouched.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Saved import progress has an unexpected format. Existing data was kept untouched.' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.version !== 1 || typeof obj.step !== 'number' || obj.step < 1 || obj.step > 6) {
    return { ok: false, error: 'Saved import progress uses an unsupported format. Existing data was kept untouched.' };
  }
  const base = createInitialGuidedImportProgress();

  // Drop legacy positional IDs (sug-proc-1, sug-freq-1) so old saved progress never attaches decisions to different wording (A1 + D10)
  const rawAcceptedFreqs = Array.isArray(obj.acceptedFrequencyIds)
    ? (obj.acceptedFrequencyIds as unknown[]).filter((id): id is string => typeof id === 'string' && !POSITIONAL_SUGGESTION_ID.test(id))
    : [];

  const rawConfirmedProcs =
    obj.confirmedProcedures && typeof obj.confirmedProcedures === 'object' && !Array.isArray(obj.confirmedProcedures)
      ? (obj.confirmedProcedures as Record<string, ConfirmedProcedureDecision>)
      : {};
  const cleanConfirmedProcs: Record<string, ConfirmedProcedureDecision> = {};
  for (const [key, val] of Object.entries(rawConfirmedProcs)) {
    if (POSITIONAL_SUGGESTION_ID.test(key)) continue;
    if (!val || typeof val !== 'object') continue;
    cleanConfirmedProcs[key] = val;
  }

  return {
    ok: true,
    progress: {
      ...base,
      ...(obj as Partial<GuidedImportProgress>),
      version: 1,
      step: obj.step as GuidedImportStep,
      extractedPages: Array.isArray(obj.extractedPages) ? (obj.extractedPages as ExtractedManualPage[]) : [],
      pageRangesAdded: Array.isArray(obj.pageRangesAdded)
        ? (obj.pageRangesAdded as GuidedImportProgress['pageRangesAdded'])
        : [],
      acceptedFrequencyIds: rawAcceptedFreqs,
      confirmedProcedures: cleanConfirmedProcs,
      figureDecisions: {
        ...base.figureDecisions,
        ...(obj.figureDecisions && typeof obj.figureDecisions === 'object'
          ? (obj.figureDecisions as GuidedImportProgress['figureDecisions'])
          : {}),
      },
    },
  };
}

async function offloadPagesToNativeFile(documentId: string | null, pages: ExtractedManualPage[]): Promise<string | null> {
  if (Platform.OS === 'web' || !FileSystem?.documentDirectory) return null;
  const dir = `${FileSystem.documentDirectory}anc-uav/guided-import-pages/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const safeId = (documentId || 'current').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'current';
  const uri = `${dir}${safeId}.json`;
  await FileSystem.writeAsStringAsync(uri, JSON.stringify(pages), { encoding: FileSystem.EncodingType.UTF8 });
  return uri;
}

async function loadPagesFromNativeFile(uri: string): Promise<ExtractedManualPage[] | null> {
  if (Platform.OS === 'web' || !FileSystem?.getInfoAsync) return null;
  const info = await FileSystem.getInfoAsync(uri);
  if (!info.exists) return null;
  const text = await FileSystem.readAsStringAsync(uri);
  const parsed = JSON.parse(text);
  return Array.isArray(parsed) ? (parsed as ExtractedManualPage[]) : null;
}

export function createGuidedImportStore(kv: KvLike = AsyncStorage) {
  let state: GuidedImportState = {
    progress: null,
    hydrated: false,
    readBlocked: false,
    storageError: null,
  };
  const subs = new Set<() => void>();
  const emit = () => subs.forEach((fn) => fn());

  async function load(): Promise<void> {
    try {
      const raw = await kv.getItem(GUIDED_IMPORT_KEY);
      if (raw === null || raw === '') {
        state = { progress: null, hydrated: true, readBlocked: false, storageError: null };
        emit();
        return;
      }
      const parsed = parseGuidedImportProgress(raw);
      if (!parsed.ok) {
        state = { progress: null, hydrated: true, readBlocked: true, storageError: parsed.error };
        emit();
        return;
      }
      let progress = parsed.progress;
      if (progress.extractedPages.length === 0 && progress.pagesFileUri) {
        try {
          const loadedPages = await loadPagesFromNativeFile(progress.pagesFileUri);
          if (loadedPages) {
            progress = { ...progress, extractedPages: loadedPages };
          }
        } catch {
          // Leave extractedPages empty if sidecar file is unreadable; UI will inform user
        }
      }
      state = { progress, hydrated: true, readBlocked: false, storageError: null };
      emit();
    } catch {
      state = {
        progress: null,
        hydrated: true,
        readBlocked: true,
        storageError: 'Saved import progress could not be read from this device. Writes are blocked so existing data is preserved.',
      };
      emit();
    }
  }

  const ready = load();

  async function save(next: GuidedImportProgress | null): Promise<{ ok: true } | { ok: false; error: string }> {
    await ready;
    if (state.readBlocked) {
      return { ok: false, error: state.storageError ?? 'Import progress storage is blocked. Reload before saving.' };
    }
    try {
      if (next === null) {
        const oldPagesUri = state.progress?.pagesFileUri;
        if (kv.removeItem) await kv.removeItem(GUIDED_IMPORT_KEY);
        else await kv.setItem(GUIDED_IMPORT_KEY, '');
        if (oldPagesUri && Platform.OS !== 'web' && FileSystem?.deleteAsync) {
          try {
            await FileSystem.deleteAsync(oldPagesUri, { idempotent: true });
          } catch {
            // Non-fatal cleanup
          }
        }
        state = { progress: null, hydrated: true, readBlocked: false, storageError: null };
        emit();
        return { ok: true };
      }
      const payload: GuidedImportProgress = { ...next, updatedAt: new Date().toISOString() };
      let toPersist: GuidedImportProgress = payload;
      const pagesChars = payload.extractedPages.reduce((sum, p) => sum + p.text.length, 0);

      // Keep large extracted text out of AsyncStorage on native (A4)
      if (pagesChars > INLINE_PAGES_CHAR_BUDGET && Platform.OS !== 'web' && FileSystem?.documentDirectory) {
        const fileUri = await offloadPagesToNativeFile(payload.documentId, payload.extractedPages);
        if (fileUri) {
          payload.pagesFileUri = fileUri;
          toPersist = { ...payload, extractedPages: [], pagesFileUri: fileUri };
        }
      }

      const serialized = JSON.stringify(toPersist);
      if (serialized.length > 1_800_000) {
        const error = 'Import session data exceeds the 1.8 MB local storage limit. Save your current progress or read a smaller page range.';
        state = { ...state, storageError: error };
        emit();
        return { ok: false, error };
      }
      await kv.setItem(GUIDED_IMPORT_KEY, serialized);
      state = { progress: payload, hydrated: true, readBlocked: false, storageError: null };
      emit();
      return { ok: true };
    } catch {
      const error = 'Could not save import progress on this device. Your latest choices may not survive a restart.';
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
    patch: (partial: Partial<GuidedImportProgress>) => {
      const base = state.progress ?? createInitialGuidedImportProgress();
      return save({ ...base, ...partial });
    },
    clear: () => save(null),
  };
}

export const guidedImportStore = createGuidedImportStore();

export function useGuidedImport(): GuidedImportState {
  return useSyncExternalStore(guidedImportStore.subscribe, guidedImportStore.get, guidedImportStore.get);
}
