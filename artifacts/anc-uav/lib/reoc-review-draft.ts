import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ReocReviewDecision, ReocReviewDecisions } from './reoc-extractor';
import type { ReocOperation } from './reoc-records';

export const REOC_REVIEW_DRAFTS_KEY = 'anc-uav.reoc-review-drafts.v1';
export const CONTENT_KEY_SCHEME = 'content-v2' as const;

type KV = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
};

export type SavedReocReviewDraft = {
  reocLabel: string;
  decisions: ReocReviewDecisions;
  updatedAt: string;
  keyScheme: typeof CONTENT_KEY_SCHEME;
  /** True once after migrating a legacy position-keyed draft to Not reviewed. */
  wasResetFromLegacyPositionKeys?: boolean;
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

function hasAnyDecision(decisions: ReocReviewDecisions): boolean {
  return Boolean(
    decisions.identity ||
      Object.keys(decisions.keyPeople).length > 0 ||
      Object.keys(decisions.contacts).length > 0 ||
      Object.keys(decisions.approvals).length > 0 ||
      Object.keys(decisions.requirements).length > 0 ||
      Object.keys(decisions.disagreements).length > 0 ||
      Object.keys(decisions.listedApprovals).length > 0,
  );
}

function hasLegacyPositionKeys(decisions: ReocReviewDecisions): boolean {
  const keys = [
    ...Object.keys(decisions.keyPeople),
    ...Object.keys(decisions.contacts),
    ...Object.keys(decisions.approvals),
    ...Object.keys(decisions.requirements),
    ...Object.keys(decisions.disagreements),
  ];
  return keys.some((key) => !key.startsWith('c2:'));
}

export function createReocReviewDraftStore(storage: KV) {
  let chain: Promise<unknown> = Promise.resolve();

  async function readDoc(): Promise<{ doc: SavedReocReviewDraftsDoc; migratedDocIds: Set<string> }> {
    const migratedDocIds = new Set<string>();
    try {
      const raw = await storage.getItem(REOC_REVIEW_DRAFTS_KEY);
      if (!raw) return { doc: { version: 1, drafts: {} }, migratedDocIds };
      const parsed = JSON.parse(raw) as { version?: unknown; drafts?: Record<string, unknown> };
      if (parsed?.version !== 1 || !parsed.drafts || typeof parsed.drafts !== 'object') {
        return { doc: { version: 1, drafts: {} }, migratedDocIds };
      }
      const drafts: Record<string, SavedReocReviewDraft> = {};
      for (const [docId, entry] of Object.entries(parsed.drafts)) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
        const item = entry as Record<string, unknown>;
        const reocLabel = typeof item.reocLabel === 'string' ? item.reocLabel : '';
        const updatedAt = typeof item.updatedAt === 'string' ? item.updatedAt : '';
        const rawDecisions = sanitizeDecisions(item.decisions);
        const isLegacy =
          item.keyScheme !== CONTENT_KEY_SCHEME || hasLegacyPositionKeys(rawDecisions);

        if (isLegacy) {
          const hadDecisions = hasAnyDecision(rawDecisions);
          if (hadDecisions) migratedDocIds.add(docId);
          drafts[docId] = {
            reocLabel,
            decisions: emptyReocReviewDecisions(),
            updatedAt,
            keyScheme: CONTENT_KEY_SCHEME,
          };
        } else {
          drafts[docId] = {
            reocLabel,
            decisions: rawDecisions,
            updatedAt,
            keyScheme: CONTENT_KEY_SCHEME,
          };
        }
      }
      if (migratedDocIds.size > 0) {
        await storage.setItem(REOC_REVIEW_DRAFTS_KEY, JSON.stringify({ version: 1, drafts }));
      }
      return { doc: { version: 1, drafts }, migratedDocIds };
    } catch {
      return { doc: { version: 1, drafts: {} }, migratedDocIds };
    }
  }

  return {
    async loadDraft(documentId: string): Promise<SavedReocReviewDraft | null> {
      const { doc, migratedDocIds } = await readDoc();
      const draft = doc.drafts[documentId];
      if (!draft) return null;
      if (migratedDocIds.has(documentId)) {
        return { ...draft, wasResetFromLegacyPositionKeys: true };
      }
      return draft;
    },
    saveDraft(
      documentId: string,
      draft: { reocLabel: string; decisions: ReocReviewDecisions },
    ): Promise<void> {
      const run = chain.then(async () => {
        const { doc } = await readDoc();
        const entries = Object.entries(doc.drafts).filter(([id]) => id !== documentId);
        entries.sort((a, b) => (b[1].updatedAt || '').localeCompare(a[1].updatedAt || ''));
        const nextDrafts: Record<string, SavedReocReviewDraft> = Object.fromEntries(entries.slice(0, 29));
        nextDrafts[documentId] = {
          reocLabel: draft.reocLabel,
          decisions: sanitizeDecisions(draft.decisions),
          updatedAt: new Date().toISOString(),
          keyScheme: CONTENT_KEY_SCHEME,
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
        const { doc } = await readDoc();
        delete doc.drafts[documentId];
        await storage.setItem(REOC_REVIEW_DRAFTS_KEY, JSON.stringify(doc));
      });
      chain = run.catch(() => undefined);
      return run;
    },
  };
}

export const reocReviewDraftStore = createReocReviewDraftStore(AsyncStorage);
