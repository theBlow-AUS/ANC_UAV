import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import {
  REOC_RECORDS_KEY,
  emptyReocRecordsDoc,
  hasPendingReconfirmations,
  normaliseReocLabel,
  readReocRecords,
  type ReocRecord,
  type ReocRecordsDoc,
} from './reoc-records';
import { mergeReocRecords } from './reoc-extractor';

type KV = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

export type ReocStoreState = {
  doc: ReocRecordsDoc | null;
  hydrated: boolean;
  readBlocked: boolean;
  reconfirmationRequired: boolean;
  error: string | null;
};

export type ReocStoreResult =
  | { ok: true; recordId?: string }
  | { ok: false; error: string };

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function createReocStore(storage: KV) {
  let state: ReocStoreState = {
    doc: null,
    hydrated: false,
    readBlocked: false,
    reconfirmationRequired: false,
    error: null,
  };
  const subscribers = new Set<() => void>();
  const emit = () => subscribers.forEach((f) => f());
  let chain: Promise<unknown>;

  function hadLegacyConfirmedApprovals(raw: string | null): boolean {
    if (!raw) return false;
    try {
      const parsed = JSON.parse(raw) as { version?: unknown; records?: Array<{ approvals?: Array<{ confirmedByUser?: unknown }> }> };
      if (parsed.version !== 1 || !Array.isArray(parsed.records)) return false;
      return parsed.records.some(
        (record) => Array.isArray(record.approvals) && record.approvals.some((a) => a.confirmedByUser === true),
      );
    } catch {
      return false;
    }
  }

  async function load() {
    try {
      const raw = await storage.getItem(REOC_RECORDS_KEY);
      const resetLegacyConfirmations = hadLegacyConfirmedApprovals(raw);
      const doc = raw === null ? emptyReocRecordsDoc() : readReocRecords(raw);
      if (raw !== null && resetLegacyConfirmations) {
        await storage.setItem(REOC_RECORDS_KEY, JSON.stringify(doc)).catch(() => undefined);
      }
      state = {
        doc,
        hydrated: true,
        readBlocked: false,
        reconfirmationRequired: hasPendingReconfirmations(doc),
        error: null,
      };
    } catch {
      state = {
        ...state,
        hydrated: true,
        readBlocked: true,
        error:
          'Saved ReOC records could not be loaded safely. Nothing has been overwritten. Reload before editing.',
      };
    }
    emit();
  }

  const ready = (chain = load());

  function mutate(
    update: (doc: ReocRecordsDoc) => { doc: ReocRecordsDoc; recordId?: string } | string,
  ): Promise<ReocStoreResult> {
    const run = chain.then(async (): Promise<ReocStoreResult> => {
      if (!state.doc || state.readBlocked) {
        return {
          ok: false,
          error: 'Reload saved ReOC records before editing. Existing data has not been overwritten.',
        };
      }
      try {
        const next = update(clone(state.doc));
        if (typeof next === 'string') return { ok: false, error: next };
        next.doc.revision = state.doc.revision + 1;
        const validated = readReocRecords(JSON.stringify(next.doc));
        await storage.setItem(REOC_RECORDS_KEY, JSON.stringify(validated));
        state = {
          doc: validated,
          hydrated: true,
          readBlocked: false,
          reconfirmationRequired: hasPendingReconfirmations(validated),
          error: null,
        };
        emit();
        return { ok: true, recordId: next.recordId };
      } catch (e) {
        return {
          ok: false,
          error:
            e instanceof Error
              ? e.message
              : 'Could not save ReOC record on this device. Existing records are unchanged.',
        };
      }
    });
    chain = run.catch(() => undefined);
    return run;
  }

  return {
    ready,
    get: () => state,
    subscribe(f: () => void) {
      subscribers.add(f);
      return () => {
        subscribers.delete(f);
      };
    },
    reload: () => {
      const run = chain.then(load);
      chain = run.catch(() => undefined);
      return run;
    },
    saveRecord: (record: ReocRecord) =>
      mutate((doc) => {
        const byId = doc.records.findIndex((r) => r.id === record.id);
        if (byId >= 0) {
          doc.records[byId] = record;
          return { doc, recordId: record.id };
        }
        const targetLabel = normaliseReocLabel(record.linkedReocLabel);
        const byLabel = targetLabel
          ? doc.records.findIndex((r) => normaliseReocLabel(r.linkedReocLabel) === targetLabel)
          : -1;
        if (byLabel >= 0) {
          const merged = mergeReocRecords(doc.records[byLabel], record);
          doc.records[byLabel] = merged;
          return { doc, recordId: merged.id };
        }
        if (doc.records.length >= 50) return 'The limit of 50 ReOC records has been reached.';
        doc.records.push(record);
        return { doc, recordId: record.id };
      }),
    removeRecord: (recordId: string) =>
      mutate((doc) => {
        if (!doc.records.some((r) => r.id === recordId)) {
          return 'That ReOC record no longer exists.';
        }
        doc.records = doc.records.filter((r) => r.id !== recordId);
        return { doc };
      }),
    confirmApproval: (recordId: string, approvalId: string, confirmed: boolean) =>
      mutate((doc) => {
        const record = doc.records.find((r) => r.id === recordId);
        if (!record) return 'That ReOC record no longer exists.';
        const approval = record.approvals.find((a) => a.id === approvalId);
        if (!approval) return 'That approval entry no longer exists.';
        approval.confirmedByUser = confirmed;
        approval.needsReconfirmation = false;
        record.updatedAt = new Date().toISOString();
        return { doc, recordId };
      }),
    updateApproval: (recordId: string, updatedApproval: ReocRecord['approvals'][number]) =>
      mutate((doc) => {
        const record = doc.records.find((r) => r.id === recordId);
        if (!record) return 'That ReOC record no longer exists.';
        const idx = record.approvals.findIndex((a) => a.id === updatedApproval.id);
        // Editing an approval always resets confirmation so confirming stays a separate, deliberate step
        const safeApproval = { ...updatedApproval, confirmedByUser: false, needsReconfirmation: false };
        if (idx >= 0) record.approvals[idx] = safeApproval;
        else record.approvals.push(safeApproval);
        record.updatedAt = new Date().toISOString();
        return { doc, recordId };
      }),
    relinkOperator: (oldLabel: string, newLabel: string) =>
      mutate((doc) => {
        const target = normaliseReocLabel(oldLabel);
        for (const record of doc.records) {
          if (normaliseReocLabel(record.linkedReocLabel) === target) {
            record.linkedReocLabel = newLabel.trim();
            record.updatedAt = new Date().toISOString();
          }
        }
        return { doc };
      }),
  };
}

export const reocStore = createReocStore(AsyncStorage);

export function useReocRecords() {
  return useSyncExternalStore(reocStore.subscribe, reocStore.get, reocStore.get);
}
