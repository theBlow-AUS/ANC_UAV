import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ReocReviewDecision, ReocReviewDecisions } from './reoc-extractor';
import type { ReocOperation } from './reoc-records';

export const REOC_REVIEW_DRAFTS_KEY = 'anc-uav.reoc-review-drafts.v1';

type KV = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

export type SavedReocReviewDraft = {
  reocLabel: string;
  decisions: ReocReviewDecisions;
  updatedAt: string;
};

type SavedReocReviewDraftsDoc = {
  version: 1;
  drafts: Record<string, SavedReocReviewDraft>;
};

export function emptyReocReviewDecisions(): ReocReviewDecisions {
  return {
    keyPeople: {},
    contacts: {},
    approvals: {},
    requirements: {},
    disagreements: {},
    listedApprovals: {},
  };
}

function isDecision(value: unknown): value is ReocReviewDecision {
  return value === 'include' || value === 'skip';
}

function sanitizeDecisionMap(raw: unknown): Record<string, ReocReviewDecision> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, ReocReviewDecision> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (isDecision(value)) out[key] = value;
  }
  return out;
}

function sanitizeDecisions(raw: unknown): ReocReviewDecisions {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return emptyReocReviewDecisions();
  const obj = raw as Record<string, unknown>;
  const listedRaw = sanitizeDecisionMap(obj.listedApprovals);
  const listedApprovals: Partial<Record<ReocOperation, ReocReviewDecision>> = {};
  for (const [key, value] of Object.entries(listedRaw)) {
    listedApprovals[key as ReocOperation] = value;
  }
  return {
    ...(isDecision(obj.identity) ? { identity: obj.identity } : {}),
    keyPeople: sanitizeDecisionMap(obj.keyPeople),
    contacts: sanitizeDecisionMap(obj.contacts),
    approvals: sanitizeDecisionMap(obj.approvals),
    requirements: sanitizeDecisionMap(obj.requirements),
    disagreements: sanitizeDecisionMap(obj.disagreements),
    listedApprovals,
  };
}

export function createReocReviewDraftStore(storage: KV) {
  let chain: Promise<unknown> = Promise.resolve();

  async function readDoc(): Promise<SavedReocReviewDraftsDoc> {
    try {
      const raw = await storage.getItem(REOC_REVIEW_DRAFTS_KEY);
      if (!raw) return { version: 1, drafts: {} };
      const parsed = JSON.parse(raw) as { version?: unknown; drafts?: Record<string, unknown> };
      if (parsed?.version !== 1 || !parsed.drafts || typeof parsed.drafts !== 'object') {
        return { version: 1, drafts: {} };
      }
      const drafts: Record<string, SavedReocReviewDraft> = {};
      for (const [docId, entry] of Object.entries(parsed.drafts)) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
        const item = entry as Record<string, unknown>;
        drafts[docId] = {
          reocLabel: typeof item.reocLabel === 'string' ? item.reocLabel : '',
          decisions: sanitizeDecisions(item.decisions),
          updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : '',
        };
      }
      return { version: 1, drafts };
    } catch {
      return { version: 1, drafts: {} };
    }
  }

  return {
    async loadDraft(documentId: string): Promise<SavedReocReviewDraft | null> {
      const doc = await readDoc();
      return doc.drafts[documentId] ?? null;
    },
    saveDraft(
      documentId: string,
      draft: { reocLabel: string; decisions: ReocReviewDecisions },
    ): Promise<void> {
      const run = chain.then(async () => {
        const doc = await readDoc();
        const entries = Object.entries(doc.drafts).filter(([id]) => id !== documentId);
        // Keep the 30 most recent drafts so storage stays bounded.
        entries.sort((a, b) => (b[1].updatedAt || '').localeCompare(a[1].updatedAt || ''));
        const nextDrafts: Record<string, SavedReocReviewDraft> = Object.fromEntries(entries.slice(0, 29));
        nextDrafts[documentId] = {
          reocLabel: draft.reocLabel,
          decisions: sanitizeDecisions(draft.decisions),
          updatedAt: new Date().toISOString(),
        };
        await storage.setItem(
          REOC_REVIEW_DRAFTS_KEY,
          JSON.stringify({ version: 1, drafts: nextDrafts }),
        );
      });
      chain = run.catch(() => undefined);
      return run;
    },
    clearDraft(documentId: string): Promise<void> {
      const run = chain.then(async () => {
        const doc = await readDoc();
        delete doc.drafts[documentId];
        await storage.setItem(REOC_REVIEW_DRAFTS_KEY, JSON.stringify(doc));
      });
      chain = run.catch(() => undefined);
      return run;
    },
  };
}

export const reocReviewDraftStore = createReocReviewDraftStore(AsyncStorage);
