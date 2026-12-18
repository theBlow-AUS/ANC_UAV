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
  /\b(?:height|altitude|agl|separation|distance|range|wind|gust|visibility|cloud|rain|endurance|battery|mass|weight|limit|maximum|min(?:imum)?)\b/i;
const FIGURE_VALUE =
  /\b\d+(?:[.,]\d+)?\s*(?:m|metres?|meters?|ft|feet|km|nm|kt|kts|knots|kg|%|°)\b/gi;

const TOPIC_SIGNALS: Array<[string, RegExp]> = [
  ['height', /\b(?:height|altitude|agl|ceiling)\b/i],
  ['people-separation', /\b(?:people|person|bystander|uninvolved persons?)\b/i],
  ['crewed-separation', /\b(?:crewed|manned) aircraft\b|\baircraft separation\b/i],
  ['wind', /\b(?:wind|gust|crosswind)\b/i],
  ['visibility', /\b(?:visibility|cloud base|rain|precipitation)\b/i],
  ['endurance', /\b(?:endurance|battery|flight time)\b/i],
  ['aircraft-distance', /\b(?:aircraft|home point|return point)\b/i],
  ['distance', /\b(?:distance|separation|range|radius)\b/i],
];

type Passage = {
  text: string;
  pageNumber: number | null;
  section: string;
};

function hasLetter(text: string) {
  return /[a-z]/i.test(text);
}

function looksLikeHeading(line: string) {
  const text = line.trim();
  if (!text || text.length > 140) return false;
  if (/^#{1,6}\s+\S/.test(text)) return true;
  if (/^\d+(?:\.\d+){0,4}\.?\s+[A-Z][^\n]{1,120}$/.test(text)) return true;
  const letters = text.replace(/[^A-Za-z]/g, '');
  return (
    letters.length >= 5 &&
    letters.length <= 100 &&
    letters === letters.toUpperCase() &&
    !/[.!?;]$/.test(text)
  );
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

function passagesFromPage(page: ExtractedManualPage): Passage[] {
  const lines = page.text.replace(/\r\n?/g, '\n').split('\n');
  const passages: Passage[] = [];
  let section = 'Section not identified';
  let buffer: string[] = [];

  const flush = () => {
    const text = buffer.join(' ').replace(/\s+/g, ' ').trim();
    buffer = [];
    if (!text) return;
    for (const chunk of splitLongPassage(text)) {
      if (chunk.length >= 28 && hasLetter(chunk)) {
        passages.push({ text: chunk, pageNumber: page.pageNumber, section });
      }
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim().replace(/\t/g, ' ');
    if (!line) {
      flush();
      continue;
    }
    if (looksLikeHeading(line)) {
      flush();
      section = line.replace(/^#{1,6}\s+/, '').trim();
      continue;
    }
    if (/^(?:[-*•▪]|\d{1,2}[.)])\s+/.test(line) && buffer.length) flush();
    buffer.push(line);
    if (/[.!?]["')\]]?$/.test(line)) flush();
  }
  flush();
  return passages;
}

function classifyPassage(text: string): ManualCandidateKind | null {
  if (FIGURE_VALUE.test(text) && FIGURE_SIGNAL.test(text)) {
    FIGURE_VALUE.lastIndex = 0;
    return 'operating-figure';
  }
  FIGURE_VALUE.lastIndex = 0;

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

function referenceFor(pageNumber: number | null, section: string) {
  const page = pageNumber === null ? 'Text file' : `PDF page ${pageNumber}`;
  return `${page} · ${section}`;
}

function sectionAtPosition(text: string, position: number) {
  let section = 'Section not identified';
  let offset = 0;
  for (const line of text.split(/\r?\n/)) {
    if (offset > position) break;
    if (looksLikeHeading(line)) section = line.replace(/^#{1,6}\s+/, '').trim();
    offset += line.length + 1;
  }
  return section;
}

function topicKeys(candidate: ManualCandidate) {
  return TOPIC_SIGNALS.filter(([, pattern]) => pattern.test(candidate.evidenceText)).map(
    ([key]) => key,
  );
}

function numericValues(text: string) {
  return Array.from(text.matchAll(FIGURE_VALUE), (match) =>
    match[0].replace(/\s+/g, '').toLowerCase(),
  ).sort();
}

function markPossibleConflicts(candidates: ManualCandidate[]) {
  const operating = candidates.filter((candidate) => candidate.kind === 'operating-figure');
  const conflicts = new Map<string, Set<string>>();

  for (let left = 0; left < operating.length; left += 1) {
    for (let right = left + 1; right < operating.length; right += 1) {
      const a = operating[left];
      const b = operating[right];
      const sharedTopic = topicKeys(a).some((topic) => topicKeys(b).includes(topic));
      const aValues = numericValues(a.evidenceText).join('|');
      const bValues = numericValues(b.evidenceText).join('|');
      if (!sharedTopic || !aValues || !bValues || aValues === bValues) continue;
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
  return null;
}

export function buildManualAnalysisIndex(input: {
  documentId: string;
  sourceFileName: string;
  sourceMimeType: string;
  extractionMethod: 'pdf' | 'text';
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

  const candidates: ManualCandidate[] = [];
  const seen = new Set<string>();
  const warnings: string[] = [];

  for (const page of input.pages) {
    if (page.method === 'empty' || !page.text.trim()) {
      warnings.push(
        page.pageNumber === null
          ? 'A text section was empty and could not be analyzed.'
          : `PDF page ${page.pageNumber} did not yield readable text.`,
      );
    }

    for (const passage of passagesFromPage(page)) {
      const kind = classifyPassage(passage.text);
      if (!kind) continue;
      const dedupeKey = `${kind}:${passage.pageNumber ?? 'text'}:${passage.section}:${passage.text.toLowerCase().replace(/\s+/g, ' ').trim()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      const id = `candidate-${passage.pageNumber ?? 'text'}-${candidates.length + 1}`;
      candidates.push({
        id,
        kind,
        title: candidateTitle(passage.text, kind),
        proposedText: passage.text,
        evidenceText: passage.text,
        pageNumber: passage.pageNumber,
        section: passage.section,
        sourceReference: referenceFor(passage.pageNumber, passage.section),
        status: 'review-required',
        possibleConflictWith: [],
      });
      if (candidates.length >= MAX_MANUAL_CANDIDATES) {
        warnings.push(
          `Candidate suggestions are capped at ${MAX_MANUAL_CANDIDATES}; search the full extracted text for additional material.`,
        );
        break;
      }
    }
    if (candidates.length >= MAX_MANUAL_CANDIDATES) break;
  }

  const indexedCandidates = markPossibleConflicts(candidates);
  if (input.pages.some((page) => page.method === 'vision-ocr')) {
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
  return index.pages.flatMap((page) => {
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
      sourceReference: referenceFor(page.pageNumber, sectionAtPosition(page.text, termIndex)),
      excerpt: page.text.slice(start, end).trim(),
    }];
  });
}

