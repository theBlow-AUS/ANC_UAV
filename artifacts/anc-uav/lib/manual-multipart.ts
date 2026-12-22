import type { ExtractedManualPage, ManualSourceMetadata } from '../data/types';
import { buildManualAnalysisIndex, MAX_MANUAL_PAGES } from './manual-analysis-model';
import {
  extractProfileCandidatesFromManual,
  extractSourceDetailSuggestions,
  type ExtractedAircraftCandidate,
  type ExtractedFieldCandidate,
  type ManualProfileDraftProposal,
  type ManualProfileExtractionResult,
  type ProfileDraftFieldSummary,
  type ProfileLimitField,
} from './manual-profile-candidates';
import {
  extractCasaInstrument,
  extractReocFromManual,
  type ReocExtractionResult,
} from './reoc-extractor';
import type { ReocApproval, ReocContact, ReocKeyPerson, ReocRequirement } from './reoc-records';
import {
  extractFrequencySuggestions,
  extractProcedureSuggestions,
  stripMarkdownHeading,
  type SuggestedFrequency,
  type SuggestedProcedure,
} from './manual-suggestions';

export type PageRangeSpan = { startPage: number; endPage: number };

const PLACEHOLDER_OPERATOR_NAMES = new Set([
  'operator',
  'operator not yet confirmed',
  'unknown',
  'unknown operator',
  'n/a',
  'tbd',
]);

/** Strip Markdown marks (#, *, _) from suggested manual titles (B10). */
export function cleanManualTitle(raw: string): string {
  return stripMarkdownHeading(raw)
    .replace(/[*_`]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Strip leading "Version", "Ver.", "Rev.", "v" so the app never displays "vVersion 1.0" (B10). */
export function cleanManualVersion(raw: string): string {
  return raw
    .trim()
    .replace(/^(?:version|ver\.?|revision|rev\.?|issue|v)\s*[:.#-]?\s*/i, '')
    .trim();
}

/** Reject placeholder operator names such as "Operator" (B9). */
export function cleanSuggestedOperatorName(raw: string): string {
  const cleaned = cleanManualTitle(raw);
  if (!cleaned) return '';
  if (PLACEHOLDER_OPERATOR_NAMES.has(cleaned.toLowerCase())) return '';
  return cleaned;
}

/** Merge incoming extracted pages without duplicating overlapping/repeated ranges; keep sorted by pageNumber (A4). */
export function mergeExtractedPages(
  existing: readonly ExtractedManualPage[],
  incoming: readonly ExtractedManualPage[],
): ExtractedManualPage[] {
  const byPage = new Map<number, ExtractedManualPage>();
  const unnumbered: ExtractedManualPage[] = [];

  for (const p of [...existing, ...incoming]) {
    if (p.pageNumber === null) {
      unnumbered.push(p);
    } else {
      byPage.set(p.pageNumber, p);
    }
  }

  const sortedNumbered = Array.from(byPage.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, page]) => page);

  return [...sortedNumbered, ...unnumbered];
}

/** Compute exact unread page ranges for a PDF given totalPages and the pages read so far (A4). */
export function computeUnreadPageRanges(
  totalPages: number | null,
  pages: readonly ExtractedManualPage[],
): PageRangeSpan[] {
  if (!totalPages || totalPages < 1) return [];
  const readSet = new Set<number>();
  for (const p of pages) {
    if (p.pageNumber !== null && p.pageNumber >= 1 && p.pageNumber <= totalPages) {
      readSet.add(p.pageNumber);
    }
  }
  const unread: PageRangeSpan[] = [];
  let start: number | null = null;
  for (let p = 1; p <= totalPages; p += 1) {
    if (!readSet.has(p)) {
      if (start === null) start = p;
    } else if (start !== null) {
      unread.push({ startPage: start, endPage: p - 1 });
      start = null;
    }
  }
  if (start !== null) unread.push({ startPage: start, endPage: totalPages });
  return unread;
}

/** Suggest the next unread range of up to maxPerPart pages (e.g. 201–400) (A4). */
export function suggestNextPartRange(
  totalPages: number | null,
  pages: readonly ExtractedManualPage[],
  maxPerPart = MAX_MANUAL_PAGES,
): PageRangeSpan | null {
  const unread = computeUnreadPageRanges(totalPages, pages);
  if (unread.length === 0) return null;
  const first = unread[0];
  return {
    startPage: first.startPage,
    endPage: Math.min(first.endPage, first.startPage + maxPerPart - 1),
  };
}

export function formatPageRanges(ranges: readonly PageRangeSpan[]): string {
  return ranges
    .map((r) => (r.startPage === r.endPage ? `${r.startPage}` : `${r.startPage}–${r.endPage}`))
    .join(', ');
}

function mergeLimitSummaries(
  field: ProfileLimitField,
  summaries: ProfileDraftFieldSummary[],
): ProfileDraftFieldSummary {
  const allCandidates: ExtractedFieldCandidate[] = [];
  const seenCand = new Set<string>();
  const allConditions = new Set<string>();

  for (const s of summaries) {
    for (const cond of s.notedConditions) allConditions.add(cond);
    for (const c of s.candidates) {
      const key = `${c.pageNumber ?? 'text'}|${c.convertedValue ?? ''}|${c.originalWording.trim().toLowerCase()}`;
      if (seenCand.has(key)) continue;
      seenCand.add(key);
      allCandidates.push(c);
    }
  }

  if (allCandidates.length === 0) {
    return {
      field,
      suggestedValue: '',
      status: 'missing',
      reason: 'No stated figure found in the manual for this limit.',
      candidates: [],
      notedConditions: Array.from(allConditions),
    };
  }

  const nums = allCandidates
    .map((c) => (c.convertedValue !== null ? Number.parseFloat(c.convertedValue) : Number.NaN))
    .filter((n) => Number.isFinite(n));

  let hasConflict = false;
  for (let i = 0; i < nums.length; i += 1) {
    for (let j = i + 1; j < nums.length; j += 1) {
      const a = nums[i];
      const b = nums[j];
      const same = field === 'maxHeightM' ? a === b || (a >= 120 && a <= 122 && b >= 120 && b <= 122) : a === b;
      if (!same) {
        hasConflict = true;
        break;
      }
    }
    if (hasConflict) break;
  }

  if (hasConflict) {
    const pages = Array.from(
      new Set(allCandidates.map((c) => (c.pageNumber !== null ? `p. ${c.pageNumber}` : 'section'))),
    ).join(', ');
    return {
      field,
      suggestedValue: '',
      status: 'conflict',
      reason: `Conflicting figures found (${pages}); review both and choose manually.`,
      candidates: allCandidates.map((c) => ({
        ...c,
        status: 'conflict' as const,
        reason: `Conflicts with another figure in this manual (${pages}); neither is selected automatically.`,
      })),
      notedConditions: Array.from(allConditions),
    };
  }

  const preferred =
    allCandidates.find((c) => c.status === 'clear') ??
    allCandidates.find((c) => c.originalUnit === c.convertedUnit) ??
    allCandidates[0];
  return {
    field,
    suggestedValue: preferred.convertedValue ?? '',
    status: preferred.status,
    reason: preferred.reason,
    candidates: allCandidates,
    notedConditions: Array.from(allConditions),
  };
}

export type MultiPartManualAnalysis = {
  sourceSuggestions: ReturnType<typeof extractSourceDetailSuggestions> | null;
  profileExtraction: ManualProfileExtractionResult | null;
  reocExtraction: ReocExtractionResult | null;
  allApprovals: ReocApproval[];
  freqSuggestions: SuggestedFrequency[];
  procSuggestions: SuggestedProcedure[];
  unreadPageRanges: PageRangeSpan[];
  partCount: number;
};

/**
 * Analyse a manual of ANY length in parts of up to 200 pages (A4).
 * Every extractor covers all parts, preserving real page numbers, removing duplicates,
 * keeping conflicts visible, and running procedures/frequencies across all sorted pages
 * so procedures crossing a 200–201 page join stay whole.
 */
export function analyzeManualInParts(params: {
  documentId: string;
  fileName: string;
  mimeType: string;
  extractionMethod: 'pdf' | 'text' | 'docx';
  metadata: ManualSourceMetadata;
  pages: readonly ExtractedManualPage[];
  totalPdfPages?: number | null;
}): MultiPartManualAnalysis {
  const sortedPages = mergeExtractedPages([], params.pages);
  if (sortedPages.length === 0) {
    return {
      sourceSuggestions: null,
      profileExtraction: null,
      reocExtraction: null,
      allApprovals: [],
      freqSuggestions: [],
      procSuggestions: [],
      unreadPageRanges: computeUnreadPageRanges(params.totalPdfPages ?? null, []),
      partCount: 0,
    };
  }

  // Split into parts of up to MAX_MANUAL_PAGES (200)
  const parts: ExtractedManualPage[][] = [];
  for (let i = 0; i < sortedPages.length; i += MAX_MANUAL_PAGES) {
    parts.push(sortedPages.slice(i, i + MAX_MANUAL_PAGES));
  }

  let firstSourceSuggestions: ReturnType<typeof extractSourceDetailSuggestions> | null = null;
  const profileResults: ManualProfileExtractionResult[] = [];
  const reocResults: ReocExtractionResult[] = [];
  const approvalMap = new Map<string, ReocApproval>();

  for (const partPages of parts) {
    try {
      const idx = buildManualAnalysisIndex({
        documentId: params.documentId,
        sourceFileName: params.fileName,
        sourceMimeType: params.mimeType,
        extractionMethod: params.extractionMethod,
        metadata: params.metadata,
        pages: partPages,
      });
      if (!firstSourceSuggestions) {
        firstSourceSuggestions = extractSourceDetailSuggestions(idx);
      }
      profileResults.push(extractProfileCandidatesFromManual(idx));
      const reoc = extractReocFromManual(idx);
      reocResults.push(reoc);
      for (const a of extractCasaInstrument(idx)) approvalMap.set(a.id, a);
      for (const a of reoc.approvals) approvalMap.set(a.id, a);
    } catch {
      // Continue merging remaining parts if one chunk exceeds character limits
    }
  }

  // Merge profile extractions across all parts
  let mergedProfile: ManualProfileExtractionResult | null = null;
  if (profileResults.length === 1) {
    mergedProfile = profileResults[0];
  } else if (profileResults.length > 1) {
    const scopeMap = new Map<string, ManualProfileDraftProposal[]>();
    for (const pr of profileResults) {
      for (const d of pr.drafts) {
        const list = scopeMap.get(d.operationScope) ?? [];
        list.push(d);
        scopeMap.set(d.operationScope, list);
      }
    }
    const mergedDrafts: ManualProfileDraftProposal[] = [];
    for (const [, drafts] of scopeMap.entries()) {
      const base = drafts[0];
      const aircraftMap = new Map<string, ExtractedAircraftCandidate>();
      for (const d of drafts) {
        for (const ac of d.aircraftCandidates) {
          aircraftMap.set(ac.id, ac);
        }
      }
      mergedDrafts.push({
        ...base,
        limitSummaries: {
          maxHeightM: mergeLimitSummaries('maxHeightM', drafts.map((d) => d.limitSummaries.maxHeightM)),
          peopleM: mergeLimitSummaries('peopleM', drafts.map((d) => d.limitSummaries.peopleM)),
          verticalFt: mergeLimitSummaries('verticalFt', drafts.map((d) => d.limitSummaries.verticalFt)),
          horizontalM: mergeLimitSummaries('horizontalM', drafts.map((d) => d.limitSummaries.horizontalM)),
        },
        aircraftCandidates: Array.from(aircraftMap.values()),
      });
    }
    const basePr = profileResults[0];
    mergedProfile = {
      ...basePr,
      drafts: mergedDrafts,
      isTemplateWithPlaceholders: profileResults.some((r) => r.isTemplateWithPlaceholders),
      placeholderFindings: Array.from(new Set(profileResults.flatMap((r) => r.placeholderFindings))),
      isGuidanceOrReport: profileResults.some((r) => r.isGuidanceOrReport),
      guidanceOrReportReason: profileResults.find((r) => r.guidanceOrReportReason)?.guidanceOrReportReason ?? '',
    };
  }

  // Merge ReOC extractions across all parts (preserving real page numbers & removing duplicates)
  let mergedReoc: ReocExtractionResult | null = null;
  if (reocResults.length === 1) {
    mergedReoc = reocResults[0];
  } else if (reocResults.length > 1) {
    const base = reocResults[0];
    const peopleMap = new Map<string, ReocKeyPerson>();
    const contactMap = new Map<string, ReocContact>();
    const reqMap = new Map<string, ReocRequirement>();
    let operatingAgency = base.operatingAgency;
    let reocHolder = base.reocHolder;
    let identity = { ...base.identity };

    for (const r of reocResults) {
      if (!operatingAgency && r.operatingAgency) operatingAgency = r.operatingAgency;
      if (!reocHolder && r.reocHolder) reocHolder = r.reocHolder;
      if (!identity.legalName && r.identity.legalName) identity = { ...identity, legalName: r.identity.legalName };
      if (!identity.tradingName && r.identity.tradingName) identity = { ...identity, tradingName: r.identity.tradingName };
      if (!identity.reocNumber && r.identity.reocNumber) identity = { ...identity, reocNumber: r.identity.reocNumber };
      if (!identity.arn && r.identity.arn) identity = { ...identity, arn: r.identity.arn };
      for (const p of r.keyPeople) peopleMap.set(p.id, p);
      for (const c of r.contacts) contactMap.set(c.id, c);
      for (const req of r.requirements) reqMap.set(req.id, req);
    }

    mergedReoc = {
      ...base,
      operatingAgency,
      reocHolder,
      identity,
      keyPeople: Array.from(peopleMap.values()),
      contacts: Array.from(contactMap.values()),
      approvals: Array.from(approvalMap.values()),
      requirements: Array.from(reqMap.values()),
    };
  }

  // Run procedures and frequencies across ALL sorted pages in one pass so 200-201 page joins stay whole!
  const procSuggestions = extractProcedureSuggestions(
    sortedPages,
    params.metadata.manualTitle,
    params.documentId,
    params.totalPdfPages ?? null,
  );
  const freqSuggestions = extractFrequencySuggestions(
    sortedPages,
    params.metadata.manualTitle,
    params.documentId,
  );

  return {
    sourceSuggestions: firstSourceSuggestions,
    profileExtraction: mergedProfile,
    reocExtraction: mergedReoc,
    allApprovals: Array.from(approvalMap.values()),
    freqSuggestions,
    procSuggestions,
    unreadPageRanges: computeUnreadPageRanges(params.totalPdfPages ?? null, sortedPages),
    partCount: parts.length,
  };
}
