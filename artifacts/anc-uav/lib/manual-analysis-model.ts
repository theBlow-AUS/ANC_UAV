import type {
  ExtractedManualPage,
  ManualAnalysisIndex,
  ManualCandidate,
  ManualCandidateKind,
  ManualPackDraft,
  ManualSourceMetadata,
} from '../data/types';

export const MAX_MANUAL_PAGES = 200;
export const MAX_MANUAL_TEXT_CHARACTERS = 900_000;
export const MAX_MANUAL_CANDIDATES = 300;
export const OPERATING_FIGURE_RESERVE = 120;
export const MAX_MANUAL_PACK_JSON_CHARACTERS = 1_900_000;

const RULE_SIGNAL =
  /\b(?:must|shall|required|prohibited|not permitted|must not|shall not|may only|is to be|are to be)\b/i;
const PROCEDURE_SIGNAL =
  /\b(?:procedure|step\s+\d+|in the event|if .* then|when .* occurs|follow these steps|immediately land|return to home)\b/i;
const CHECKLIST_SIGNAL =
  /(?:^\s*(?:[-*•▪]|\d{1,2}[.)])\s+|\b(?:checklist|pre-flight|preflight|post-flight|postflight)\b)/i;
const CHECKLIST_ACTION =
  /\b(?:check|confirm|ensure|verify|inspect|record|test|review|complete|secure|brief|notify)\b/i;
const COMMUNICATION_SIGNAL =
  /\b(?:radio|frequency|frequencies|call sign|callsign|transmit|communications|communication|vhf|mhz|handover|readback)\b/i;
const FIGURE_SIGNAL =
  /\b(?:height|altitude|agl|above\s+ground\s+level|high|ceiling|separation|vertically|horizontally|distance|range|wind|gust|visibility|cloud|rain|endurance|battery|mass|weight|limit|maximum|min(?:imum)?|within\s+\d+(?:[.,]\d+)?\s*(?:m|metres?|meters?|ft|feet|km|nm)|from\s+(?:any\s+)?(?:person|people|bystander|uninvolved|pilot|home|crewed|manned|aircraft|conventionally\s+piloted))\b/i;
const FIGURE_VALUE =
  /\b\d+(?:[.,]\d+)?\s*(?:m|metres?|meters?|ft|feet|km|nm|kt|kts|knots|kg|%|°)\b/gi;
const SENTENCE_HEADING_EXCLUSION =
  /\b(?:must|shall|should|may|can|cannot|will|would|permitted|prohibited|required|maintain|exceed|exceeds|operate|operated|fly|flown|unless|except|including|where|when|if|is|are|be|not)\b/i;
const CONTENTS_DOT_LEADER = /(?:\.{3,}|(?:\.\s){3,})\s*\d{1,4}\s*$/;
const TABLE_DELIMITER = /\s{2,}|\t|\|/;

type Passage = {
  text: string;
  pageNumber: number | null;
  section: string;
  isTableRow?: boolean;
};

function hasLetter(text: string) {
  return /[a-z]/i.test(text);
}

function isContentsLine(line: string) {
  const text = line.trim();
  if (!text) return false;
  if (CONTENTS_DOT_LEADER.test(text)) return true;
  if (/^table of contents$/i.test(text)) return true;
  return false;
}

function isTableRowLine(line: string) {
  const text = line.trim();
  if (!text || isContentsLine(text)) return false;
  if (!TABLE_DELIMITER.test(text)) return false;
  const columns = text.split(TABLE_DELIMITER).map((col) => col.trim()).filter(Boolean);
  if (columns.length < 2) return false;
  FIGURE_VALUE.lastIndex = 0;
  const hasFigure = FIGURE_VALUE.test(text);
  FIGURE_VALUE.lastIndex = 0;
  return hasFigure && hasLetter(columns[0]);
}

function looksLikeHeading(line: string, nextLine?: string) {
  const text = line.trim();
  if (!text || text.length > 140) return false;
  if (isContentsLine(text)) return false;
  if (isTableRowLine(text)) return false;
  if (/^#{1,6}\s+\S/.test(text)) return true;

  if (/^\d+(?:\.\d+){0,4}\.?\s+[A-Z][^\n]{1,120}$/.test(text)) {
    if (/[.!?;:,]$/.test(text)) return false;
    FIGURE_VALUE.lastIndex = 0;
    const hasFigure = FIGURE_VALUE.test(text);
    FIGURE_VALUE.lastIndex = 0;
    if (hasFigure) return false;
    if (SENTENCE_HEADING_EXCLUSION.test(text)) return false;
    const words = text.split(/\s+/);
    if (words.length > 10 || text.length > 90) return false;
    if (nextLine) {
      const next = nextLine.trim();
      if (next && /^[a-z]/.test(next)) return false;
    }
    return true;
  }

  const letters = text.replace(/[^A-Za-z]/g, '');
  if (
    letters.length >= 5 &&
    letters.length <= 100 &&
    letters === letters.toUpperCase() &&
    !/[.!?;:]$/.test(text)
  ) {
    FIGURE_VALUE.lastIndex = 0;
    const hasFigure = FIGURE_VALUE.test(text);
    FIGURE_VALUE.lastIndex = 0;
    return !hasFigure;
  }
  return false;
}

function splitLongPassage(text: string, limit = 2_200) {
  const chunks: string[] = [];
  let remaining = text.trim();

  while (remaining.length > limit) {
    let splitAt = remaining.lastIndexOf(' ', limit);
    if (splitAt < Math.floor(limit * 0.6)) splitAt = limit;
    chunks.push(remaining.slice(0, splitAt).trim());
    remaining = remaining.slice(splitAt).trim();
  }

  if (remaining) chunks.push(remaining);
  return chunks;
}

function passagesFromPage(
  page: ExtractedManualPage,
  carriedHeading: string | null,
): { passages: Passage[]; lastHeading: string | null } {
  const lines = page.text.replace(/\r\n?/g, '\n').split('\n');
  const passages: Passage[] = [];
  let lastHeading = carriedHeading;
  let section = carriedHeading ? `${carriedHeading} (continued)` : 'Section not identified';
  let buffer: string[] = [];

  const flush = (isTableRow = false) => {
    const text = buffer.join(' ').replace(/\s+/g, ' ').trim();
    buffer = [];
    if (!text) return;
    const minLength = isTableRow ? 12 : 24;
    for (const chunk of splitLongPassage(text)) {
      if (chunk.length >= minLength && hasLetter(chunk)) {
        passages.push({ text: chunk, pageNumber: page.pageNumber, section, isTableRow });
      }
    }
  };

  for (let index = 0; index < lines.length; index += 1) {
    const rawLine = lines[index];
    const line = rawLine.trim();
    if (!line) {
      flush();
      continue;
    }
    if (isContentsLine(line)) {
      flush();
      continue;
    }
    const nextLine = lines[index + 1];
    if (looksLikeHeading(line, nextLine)) {
      flush();
      lastHeading = line.replace(/^#{1,6}\s+/, '').trim();
      section = lastHeading;
      continue;
    }
    if (isTableRowLine(line)) {
      flush();
      buffer.push(line.replace(/\t/g, '  '));
      flush(true);
      continue;
    }
    if (/^(?:[-*•▪]|\d{1,2}[.)]|[a-z][.)])\s+/.test(line) && buffer.length) flush();
    buffer.push(line.replace(/\t/g, ' '));
    if (/[.!?]["')\]]?$/.test(line)) flush();
  }
  flush();
  return { passages, lastHeading };
}

function classifyPassage(text: string, isTableRow = false): ManualCandidateKind | null {
  FIGURE_VALUE.lastIndex = 0;
  const hasFigureValue = FIGURE_VALUE.test(text);
  FIGURE_VALUE.lastIndex = 0;
  if (hasFigureValue && (FIGURE_SIGNAL.test(text) || isTableRow)) {
    return 'operating-figure';
  }

  if (COMMUNICATION_SIGNAL.test(text)) return 'communications';
  if (CHECKLIST_SIGNAL.test(text) && CHECKLIST_ACTION.test(text)) return 'checklist';
  if (PROCEDURE_SIGNAL.test(text)) return 'procedure';
  if (RULE_SIGNAL.test(text)) return 'rule';
  return null;
}

function candidateTitle(text: string, kind: ManualCandidateKind) {
  const firstLine = text.split(/[.!?]\s|\n/)[0]?.trim() ?? text.trim();
  const label = firstLine.length > 84 ? `${firstLine.slice(0, 81).trimEnd()}…` : firstLine;
  return label || kind.replace('-', ' ');
}

function referenceFor(
  pageNumber: number | null,
  section: string,
  extractionMethod?: 'pdf' | 'text' | 'docx',
) {
  const page =
    pageNumber !== null
      ? `PDF page ${pageNumber}`
      : extractionMethod === 'docx'
        ? 'Word document'
        : 'Text file';
  return `${page} · ${section}`;
}

function sectionAtPosition(text: string, position: number, carriedHeading: string | null = null) {
  let section = carriedHeading ? `${carriedHeading} (continued)` : 'Section not identified';
  let offset = 0;
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (offset > position) break;
    if (looksLikeHeading(line, lines[index + 1])) {
      section = line.replace(/^#{1,6}\s+/, '').trim();
    }
    offset += line.length + 1;
  }
  return section;
}

type ConflictDirection = 'max' | 'min' | 'neutral';

function figureDirection(text: string): ConflictDirection {
  const hasMax =
    /\b(?:maximum|max|not exceed|must not exceed|shall not exceed|cannot be flown more than|no more than|below|under|exceeds|up to)\b/i.test(
      text,
    );
  const hasMin =
    /\b(?:minimum|min|at least|maintain a distance|no closer than|clear of|within\s+\d)\b/i.test(text);
  if (hasMax && !hasMin) return 'max';
  if (hasMin && !hasMax) return 'min';
  return 'neutral';
}

function normalizeHeightValue(raw: string) {
  const match = raw.match(/^(\d+(?:[.,]\d+)?)\s*(m|metres?|meters?|ft|feet)$/i);
  if (!match) return raw;
  const value = Number.parseFloat(match[1].replace(',', '.'));
  const unit = match[2].toLowerCase();
  if ((unit === 'ft' || unit === 'feet') && Math.abs(value - 400) < 0.5) {
    return 'height:120m-equiv';
  }
  if ((unit === 'm' || unit.startsWith('met')) && value >= 120 && value <= 122) {
    return 'height:120m-equiv';
  }
  return raw;
}

function extractAircraftModelKey(text: string) {
  const match = text.match(
    /\b(dji\s+[a-z0-9]+(?:\s+[a-z0-9]+){0,2}|matrice\s*[0-9]+[a-z0-9/]*|mavic\s*[a-z0-9]+|mini\s*[0-9a-z]*|phantom\s*[0-9a-z\s]{1,8}|inspire\s*[0-9a-z]+)\b/i,
  );
  return match ? match[1].toLowerCase().replace(/\s+/g, ' ').trim() : null;
}

function conflictTopics(candidate: ManualCandidate): string[] {
  const text = candidate.evidenceText;
  const topics: string[] = [];

  if (/\b(?:height|altitude|agl|above\s+ground\s+level|ceiling)\b/i.test(text) || /\b(?:ft|feet|m|metres?|meters?)\s+high\b/i.test(text)) {
    topics.push('height');
  }
  if (/\b(?:people|person|bystander|uninvolved persons?)\b/i.test(text)) {
    topics.push('people-separation');
  }
  if (/\b(?:crewed|manned|conventionally\s+piloted)\s+aircraft\b|\baircraft separation\b/i.test(text)) {
    if (/\bvertic(?:al|ally)\b/i.test(text)) topics.push('crewed-vertical');
    if (/\bhorizont(?:al|ally)\b/i.test(text)) topics.push('crewed-horizontal');
    if (!/\bvertic(?:al|ally)\b|\bhorizont(?:al|ally)\b/i.test(text)) topics.push('crewed-separation');
  }
  if (/\b(?:wind|gust|crosswind)\b/i.test(text)) {
    topics.push('wind');
  }
  if (/\b(?:visibility|cloud base|rain|precipitation)\b/i.test(text)) {
    topics.push('visibility');
  }
  if (/\b(?:endurance|battery|flight time)\b/i.test(text)) {
    topics.push('endurance');
  }
  const modelKey = extractAircraftModelKey(text);
  if (modelKey && /\b(?:from\s+pilot|home\s+point|return\s+point|maximum\s+distance)\b/i.test(`${candidate.section} ${text}`)) {
    topics.push(`aircraft-distance:${modelKey}`);
  }

  return topics;
}

function normalizedValuesForTopic(text: string, topic: string) {
  FIGURE_VALUE.lastIndex = 0;
  const raw = Array.from(text.matchAll(FIGURE_VALUE), (match) =>
    match[0].replace(/\s+/g, '').toLowerCase(),
  );
  if (topic === 'height') {
    return Array.from(new Set(raw.map(normalizeHeightValue))).sort();
  }
  return Array.from(new Set(raw)).sort();
}

function markPossibleConflicts(candidates: ManualCandidate[]) {
  const operating = candidates.filter((candidate) => candidate.kind === 'operating-figure');
  const conflicts = new Map<string, Set<string>>();

  for (let left = 0; left < operating.length; left += 1) {
    for (let right = left + 1; right < operating.length; right += 1) {
      const a = operating[left];
      const b = operating[right];
      const aTopics = conflictTopics(a);
      const bTopics = conflictTopics(b);
      const sharedTopics = aTopics.filter((topic) => bTopics.includes(topic));
      if (!sharedTopics.length) continue;

      const aDir = figureDirection(a.evidenceText);
      const bDir = figureDirection(b.evidenceText);
      if (aDir !== 'neutral' && bDir !== 'neutral' && aDir !== bDir) continue;

      let differs = false;
      for (const topic of sharedTopics) {
        const aValues = normalizedValuesForTopic(a.evidenceText, topic).join('|');
        const bValues = normalizedValuesForTopic(b.evidenceText, topic).join('|');
        if (aValues && bValues && aValues !== bValues) {
          differs = true;
          break;
        }
      }
      if (!differs) continue;

      const aConflicts = conflicts.get(a.id) ?? new Set<string>();
      const bConflicts = conflicts.get(b.id) ?? new Set<string>();
      aConflicts.add(b.id);
      bConflicts.add(a.id);
      conflicts.set(a.id, aConflicts);
      conflicts.set(b.id, bConflicts);
    }
  }

  return candidates.map((candidate) => ({
    ...candidate,
    possibleConflictWith: Array.from(conflicts.get(candidate.id) ?? []),
  }));
}

export function validateManualMetadata(metadata: ManualSourceMetadata) {
  const required: Array<[keyof ManualSourceMetadata, string]> = [
    ['operatorName', 'Operator name'],
    ['sourceIssuer', 'Source issuer'],
    ['manualTitle', 'Manual title'],
    ['manualVersion', 'Manual revision or Unknown'],
    ['country', 'Country'],
    ['region', 'State or region'],
    ['rightsNote', 'Storage-rights note'],
  ];

  for (const [key, label] of required) {
    const value = metadata[key];
    if (typeof value !== 'string' || !value.trim()) {
      return `${label} is required.`;
    }
    if (value.length > 500) return `${label} must be 500 characters or less.`;
  }

  if (!metadata.rightsConfirmed) {
    return 'Confirm that you are permitted to store this file on this device.';
  }
  if (metadata.reocLabel.length > 160) return 'ReOC label must be 160 characters or less.';
  if (metadata.effectiveDateNote.length > 500) {
    return 'Effective-date note must be 500 characters or less.';
  }
  if (metadata.documentSetId !== undefined && metadata.documentSetId.length > 120) {
    return 'Document set ID must be 120 characters or less.';
  }
  if (metadata.documentSetLabel !== undefined && metadata.documentSetLabel.length > 200) {
    return 'Document set name must be 200 characters or less.';
  }
  if (
    metadata.partNumber !== undefined &&
    (!Number.isInteger(metadata.partNumber) || metadata.partNumber < 1 || metadata.partNumber > 50)
  ) {
    return 'Part number must be a whole number between 1 and 50.';
  }
  if (
    metadata.partCount !== undefined &&
    (!Number.isInteger(metadata.partCount) || metadata.partCount < 1 || metadata.partCount > 50)
  ) {
    return 'Total parts must be a whole number between 1 and 50.';
  }
  return null;
}

function normalizeEvidenceKey(pageNumber: number | null, evidenceText: string) {
  return `${pageNumber ?? 'text'}::${evidenceText.toLowerCase().replace(/\s+/g, ' ').trim()}`;
}

export function mergeReviewDecisions(
  previous: ManualAnalysisIndex,
  next: ManualAnalysisIndex,
): ManualAnalysisIndex {
  const byEvidence = new Map<string, ManualCandidate>();
  for (const candidate of previous.candidates) {
    byEvidence.set(normalizeEvidenceKey(candidate.pageNumber, candidate.evidenceText), candidate);
  }

  const mergedCandidates = next.candidates.map((candidate) => {
    const prior = byEvidence.get(normalizeEvidenceKey(candidate.pageNumber, candidate.evidenceText));
    if (!prior) return candidate;
    return {
      ...candidate,
      status: prior.status,
      proposedText: prior.proposedText,
    };
  });

  return {
    ...next,
    reviewCount: previous.reviewCount,
    candidates: mergedCandidates,
  };
}

export function formatExtractedManualTextExport(index: ManualAnalysisIndex) {
  const headerLines = [
    `ANC UAV Extracted Manual Text`,
    `Title: ${index.metadata.manualTitle}`,
    `Operator: ${index.metadata.operatorName}${index.metadata.reocLabel ? ` (${index.metadata.reocLabel})` : ''}`,
    `Revision: ${index.metadata.manualVersion}`,
    `Source file: ${index.sourceFileName}`,
    index.metadata.documentSetLabel
      ? `Document set: ${index.metadata.documentSetLabel}${index.metadata.partNumber ? ` · Part ${index.metadata.partNumber}${index.metadata.partCount ? ` of ${index.metadata.partCount}` : ''}` : ''}`
      : '',
    `Extracted at: ${index.createdAt}`,
    `Pages: ${index.pages.length}`,
  ].filter(Boolean);

  const pageBlocks = index.pages.map((page, idx) => {
    const label = page.pageNumber === null ? `Section ${idx + 1}` : `Page ${page.pageNumber}`;
    const coverage =
      typeof page.imageCoverage === 'number'
        ? ` · image coverage ${Math.round(page.imageCoverage * 100)}%`
        : '';
    return `=== ${label} (${page.method}${coverage}) ===\n${page.text}`;
  });

  return `${headerLines.join('\n')}\n\n${pageBlocks.join('\n\n')}\n`;
}

export function buildManualAnalysisIndex(input: {
  documentId: string;
  sourceFileName: string;
  sourceMimeType: string;
  extractionMethod: 'pdf' | 'text' | 'docx';
  metadata: ManualSourceMetadata;
  pages: ExtractedManualPage[];
  now?: string;
}): ManualAnalysisIndex {
  if (!input.documentId.trim()) throw new Error('A local document identifier is required.');
  if (!input.pages.length) throw new Error('No document pages or text were extracted.');
  if (input.pages.length > MAX_MANUAL_PAGES) {
    throw new Error(`This document has more than ${MAX_MANUAL_PAGES} pages. Split it into smaller files.`);
  }

  const characterCount = input.pages.reduce((sum, page) => sum + page.text.length, 0);
  if (characterCount > MAX_MANUAL_TEXT_CHARACTERS) {
    throw new Error('Extracted text exceeds the 900,000-character local analysis limit.');
  }

  const figureCandidates: Array<{ order: number; candidate: ManualCandidate }> = [];
  const otherCandidates: Array<{ order: number; candidate: ManualCandidate }> = [];
  const seen = new Set<string>();
  const warnings: string[] = [];
  let carriedHeading: string | null = null;
  let order = 0;

  for (const page of input.pages) {
    if (page.method === 'empty' || !page.text.trim()) {
      warnings.push(
        page.pageNumber === null
          ? 'A text section was empty and could not be analyzed.'
          : `PDF page ${page.pageNumber} did not yield readable text.`,
      );
    }
    if (
      page.ocrSkippedImageHeavy ||
      (typeof page.imageCoverage === 'number' &&
        page.imageCoverage >= 0.45 &&
        page.method === 'embedded-text' &&
        page.text.trim().length < 250)
    ) {
      warnings.push(
        page.pageNumber === null
          ? 'A picture-heavy section was not read with OCR. Check the original file.'
          : `PDF page ${page.pageNumber} is mostly picture/image content and was not read with OCR. Check the original page.`,
      );
    }

    const extracted = passagesFromPage(page, carriedHeading);
    carriedHeading = extracted.lastHeading;

    for (const passage of extracted.passages) {
      const kind = classifyPassage(passage.text, passage.isTableRow);
      if (!kind) continue;
      const dedupeKey = `${kind}:${passage.pageNumber ?? 'text'}:${passage.section}:${passage.text.toLowerCase().replace(/\s+/g, ' ').trim()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      order += 1;
      const candidate: ManualCandidate = {
        id: `candidate-${passage.pageNumber ?? 'text'}-${order}`,
        kind,
        title: candidateTitle(passage.text, kind),
        proposedText: passage.text,
        evidenceText: passage.text,
        pageNumber: passage.pageNumber,
        section: passage.section,
        sourceReference: referenceFor(passage.pageNumber, passage.section, input.extractionMethod),
        status: 'review-required',
        possibleConflictWith: [],
      };
      if (kind === 'operating-figure') {
        figureCandidates.push({ order, candidate });
      } else {
        otherCandidates.push({ order, candidate });
      }
    }
  }

  const totalFound = figureCandidates.length + otherCandidates.length;
  let selectedEntries: Array<{ order: number; candidate: ManualCandidate }>;
  if (totalFound <= MAX_MANUAL_CANDIDATES) {
    selectedEntries = [...figureCandidates, ...otherCandidates];
  } else {
    const figureQuota = Math.min(
      figureCandidates.length,
      Math.max(OPERATING_FIGURE_RESERVE, MAX_MANUAL_CANDIDATES - otherCandidates.length),
    );
    const keptFigures = figureCandidates.slice(0, Math.min(figureQuota, MAX_MANUAL_CANDIDATES));
    const remainingSlots = Math.max(0, MAX_MANUAL_CANDIDATES - keptFigures.length);
    const keptOthers = otherCandidates.slice(0, remainingSlots);
    selectedEntries = [...keptFigures, ...keptOthers];
    warnings.push(
      `Candidate suggestions are capped at ${MAX_MANUAL_CANDIDATES} (operating figures were prioritized); search the full extracted text for additional material.`,
    );
  }

  const candidates = selectedEntries
    .sort((left, right) => left.order - right.order)
    .map((entry, idx) => ({
      ...entry.candidate,
      id: `candidate-${entry.candidate.pageNumber ?? 'text'}-${idx + 1}`,
    }));

  const indexedCandidates = markPossibleConflicts(candidates);
  if (input.pages.some((page) => page.method === 'vision-ocr' || page.method === 'embedded-and-ocr')) {
    warnings.push('OCR text can contain recognition errors. Compare every passage with the original page.');
  }
  if (!indexedCandidates.length) {
    warnings.push('No candidate passages matched the local review patterns. The full extracted text remains searchable.');
  }

  return {
    schemaVersion: 1,
    documentId: input.documentId,
    sourceFileName: input.sourceFileName,
    sourceMimeType: input.sourceMimeType,
    extractionMethod: input.extractionMethod,
    createdAt: input.now ?? new Date().toISOString(),
    metadata: { ...input.metadata },
    pages: input.pages.map((page) => ({ ...page })),
    candidates: indexedCandidates,
    reviewCount: 0,
    warnings: Array.from(new Set(warnings)),
  };
}

function safeId(value: string) {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 54) || 'manual';
}

function sourceReference(candidate: ManualCandidate) {
  const excerpt = candidate.evidenceText.replace(/\s+/g, ' ').trim();
  const quote = excerpt.length > 170 ? `${excerpt.slice(0, 167).trimEnd()}…` : excerpt;
  return `${candidate.sourceReference} · “${quote}”`.slice(0, 500);
}

function contentSections(candidates: ManualCandidate[]) {
  const sections: Array<{ heading: string; body: string }> = [];
  let currentHeading = '';
  let currentRecords: string[] = [];
  let currentLength = 0;

  const flush = () => {
    if (!currentRecords.length) return;
    sections.push({
      heading: currentHeading.slice(0, 300) || `Reviewed material ${sections.length + 1}`,
      body: currentRecords.join('\n\n'),
    });
    currentHeading = '';
    currentRecords = [];
    currentLength = 0;
  };

  for (const candidate of candidates) {
    const record =
      `${candidate.sourceReference}\n${candidate.kind.toUpperCase()}: ${candidate.title}\n` +
      `Reviewed text: ${candidate.proposedText}\nEvidence: ${candidate.evidenceText}`;
    if (record.length > 90_000) {
      throw new Error('A reviewed passage is too large for a local content-pack section.');
    }
    const addedLength = record.length + (currentRecords.length ? 2 : 0);
    if (currentLength + addedLength > 90_000) flush();
    if (!currentRecords.length) currentHeading = candidate.section;
    currentRecords.push(record);
    currentLength += record.length + (currentRecords.length > 1 ? 2 : 0);
  }
  flush();
  if (sections.length > 100) {
    throw new Error('The selected reviewed material exceeds the 100-section local pack limit.');
  }
  return sections;
}

export function buildManualPackDraft(
  index: ManualAnalysisIndex,
  reviewNumber: number,
): ManualPackDraft {
  const selected = index.candidates.filter((candidate) => candidate.status === 'accepted');
  if (!selected.length) throw new Error('Accept at least one candidate before saving a pack.');
  if (selected.length > MAX_MANUAL_CANDIDATES) {
    throw new Error(`A pack can contain at most ${MAX_MANUAL_CANDIDATES} reviewed entries.`);
  }

  const sourceDocumentId = `source-${safeId(index.documentId).slice(-80)}`;
  const checklists = selected.filter((candidate) => candidate.kind === 'checklist');
  const otherEntries = selected.filter((candidate) => candidate.kind !== 'checklist');
  const checklistGroups: ManualCandidate[][] = [];
  for (let start = 0; start < checklists.length; start += 200) {
    checklistGroups.push(checklists.slice(start, start + 200));
  }

  const pack: ManualPackDraft = {
    schemaVersion: 1,
    packId: `manual-${safeId(index.metadata.reocLabel || index.metadata.operatorName)}-${safeId(index.metadata.manualTitle)}`.slice(0, 100),
    name: `${index.metadata.operatorName}${index.metadata.reocLabel ? ` · ${index.metadata.reocLabel}` : ''} · ${index.metadata.manualTitle}`.slice(0, 200),
    issuer: index.metadata.sourceIssuer.slice(0, 300),
    jurisdiction: {
      country: index.metadata.country.slice(0, 100),
      region: index.metadata.region.slice(0, 150),
    },
    version: `${index.metadata.manualVersion} · review ${Math.max(1, reviewNumber)}`.slice(0, 100),
    sourceNote: [
      `Operator: ${index.metadata.operatorName}`,
      index.metadata.reocLabel ? `ReOC: ${index.metadata.reocLabel}` : '',
      `Manual: ${index.metadata.manualTitle} · ${index.metadata.manualVersion}`,
      index.metadata.effectiveDateNote ? `Effective-date note: ${index.metadata.effectiveDateNote}` : 'Effective date: not supplied',
      `Local extraction created at ${index.createdAt}. User review does not establish operational approval.`,
    ].filter(Boolean).join(' · ').slice(0, 2_000),
    rightsSummary: `${index.metadata.rightsNote} User declaration only; not independently verified.`.slice(0, 2_000),
    documents: [
      {
        id: sourceDocumentId,
        title: index.metadata.manualTitle.slice(0, 2_000),
        source: index.metadata.sourceIssuer.slice(0, 2_000),
        version: index.metadata.manualVersion.slice(0, 100),
        category: 'manual',
        sections: contentSections(selected),
      },
    ],
    rules: otherEntries.map((candidate) => ({
      id: candidate.id.slice(0, 100),
      title: candidate.title.slice(0, 2_000),
      sourceDocumentId,
      sourceReference: sourceReference(candidate),
      statement: candidate.proposedText.slice(0, 10_000),
    })),
    checklists: checklistGroups.map((group, indexInPack) => ({
      id: `reviewed-checklist-${indexInPack + 1}`,
      title: `${index.metadata.manualTitle} · reviewed checklist ${indexInPack + 1}`.slice(0, 2_000),
      sourceDocumentId,
      items: group.map((candidate) => {
        if (candidate.proposedText.length > 1_000) {
          throw new Error('Shorten checklist entries to 1,000 characters or less before saving.');
        }
        return {
          id: candidate.id,
          label: candidate.proposedText,
          sourceReference: sourceReference(candidate),
        };
      }),
    })),
  };

  const serialized = JSON.stringify(pack);
  if (serialized.length > MAX_MANUAL_PACK_JSON_CHARACTERS) {
    throw new Error('The reviewed content pack exceeds the 1.9 MB local limit.');
  }
  return pack;
}

export function searchManualIndex(index: ManualAnalysisIndex, query: string) {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  let carriedHeading: string | null = null;
  return index.pages.flatMap((page) => {
    const pageHeadingBefore = carriedHeading;
    const lines = page.text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      if (looksLikeHeading(lines[i], lines[i + 1])) {
        carriedHeading = lines[i].replace(/^#{1,6}\s+/, '').trim();
      }
    }
    const normalized = page.text.toLocaleLowerCase();
    const firstMatch = terms.every((term) => normalized.includes(term));
    if (!firstMatch) return [];
    const termIndex = Math.max(0, normalized.indexOf(terms[0]));
    const start = Math.max(0, termIndex - 110);
    const end = Math.min(page.text.length, termIndex + 260);
    return [{
      documentId: index.documentId,
      documentTitle: index.metadata.manualTitle,
      operatorName: index.metadata.operatorName,
      reocLabel: index.metadata.reocLabel,
      sourceReference: referenceFor(
        page.pageNumber,
        sectionAtPosition(page.text, termIndex, pageHeadingBefore),
        index.extractionMethod,
      ),
      excerpt: page.text.slice(start, end).trim(),
    }];
  });
}

