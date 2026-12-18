import * as FileSystem from 'expo-file-system/legacy';
import {
  MAX_MANUAL_PAGES,
  MAX_MANUAL_TEXT_CHARACTERS,
} from './manual-analysis-model';
import type {
  ExtractedManualPage,
  ManualAnalysisIndex,
  ManualCandidate,
  ManualCandidateKind,
  ManualCandidateStatus,
  ManualPageMethod,
  ManualSourceMetadata,
} from '../data/types';

const MAX_INDEX_CHARACTERS = 2_000_000;
const MAX_TEXT_FILE_CHARACTERS = 180_000;
const MAX_IMPORT_BYTES = 30 * 1024 * 1024;
let pdfExtractionActive = false;

const candidateKinds = new Set<ManualCandidateKind>([
  'rule',
  'procedure',
  'checklist',
  'communications',
  'operating-figure',
]);
const candidateStatuses = new Set<ManualCandidateStatus>([
  'review-required',
  'accepted',
  'discarded',
]);
const pageMethods = new Set<ManualPageMethod>([
  'embedded-text',
  'vision-ocr',
  'plain-text',
  'empty',
]);

export class ManualAnalysisCancelledError extends Error {
  constructor() {
    super('Manual analysis was cancelled. No partial result was saved.');
    this.name = 'ManualAnalysisCancelledError';
  }
}

export type ManualExtractionProgress = {
  completedPages: number;
  totalPages: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function boundedString(value: unknown, label: string, maxLength: number) {
  if (typeof value !== 'string' || value.length > maxLength) {
    throw new Error(`${label} is missing or too long in the saved local index.`);
  }
  return value;
}

function parseMetadata(value: unknown): ManualSourceMetadata {
  if (!isRecord(value)) throw new Error('The saved manual metadata is invalid.');
  const fields = [
    'operatorName',
    'reocLabel',
    'sourceIssuer',
    'manualTitle',
    'manualVersion',
    'country',
    'region',
    'effectiveDateNote',
    'rightsNote',
  ] as const;
  const result = Object.fromEntries(
    fields.map((field) => [field, boundedString(value[field], `Manual ${field}`, 500)]),
  ) as Pick<ManualSourceMetadata, (typeof fields)[number]>;
  if (typeof value.rightsConfirmed !== 'boolean') {
    throw new Error('The saved manual storage-rights confirmation is invalid.');
  }
  return { ...result, rightsConfirmed: value.rightsConfirmed };
}

export function validateManualAnalysisIndex(value: unknown): ManualAnalysisIndex {
  if (!isRecord(value) || value.schemaVersion !== 1) {
    throw new Error('Unsupported or invalid local manual-analysis index.');
  }
  const pagesRaw = value.pages;
  const candidatesRaw = value.candidates;
  if (!Array.isArray(pagesRaw) || pagesRaw.length === 0 || pagesRaw.length > MAX_MANUAL_PAGES) {
    throw new Error('The local manual index has an invalid page list.');
  }
  if (!Array.isArray(candidatesRaw) || candidatesRaw.length > 300) {
    throw new Error('The local manual index has an invalid candidate list.');
  }
  const pages = pagesRaw.map((item) => {
    if (!isRecord(item)) throw new Error('A saved manual page is invalid.');
    const pageNumber = item.pageNumber;
    if (
      pageNumber !== null &&
      (!Number.isInteger(pageNumber) || Number(pageNumber) < 1 || Number(pageNumber) > MAX_MANUAL_PAGES)
    ) {
      throw new Error('A saved manual page number is invalid.');
    }
    if (typeof item.method !== 'string' || !pageMethods.has(item.method as ManualPageMethod)) {
      throw new Error('A saved manual extraction method is invalid.');
    }
    return {
      pageNumber: pageNumber as number | null,
      method: item.method as ManualPageMethod,
      text: boundedString(item.text, 'Extracted page text', MAX_MANUAL_TEXT_CHARACTERS),
    };
  });
  const textLength = pages.reduce((sum, page) => sum + page.text.length, 0);
  if (textLength > MAX_MANUAL_TEXT_CHARACTERS) {
    throw new Error('The saved manual text exceeds the local analysis limit.');
  }
  const candidates: ManualCandidate[] = candidatesRaw.map((item) => {
    if (!isRecord(item)) throw new Error('A saved manual candidate is invalid.');
    if (typeof item.kind !== 'string' || !candidateKinds.has(item.kind as ManualCandidateKind)) {
      throw new Error('A saved manual candidate type is invalid.');
    }
    if (
      typeof item.status !== 'string' ||
      !candidateStatuses.has(item.status as ManualCandidateStatus)
    ) {
      throw new Error('A saved manual candidate status is invalid.');
    }
    if (!Array.isArray(item.possibleConflictWith) || item.possibleConflictWith.some((id) => typeof id !== 'string')) {
      throw new Error('A saved manual conflict reference is invalid.');
    }
    const pageNumber = item.pageNumber;
    if (
      pageNumber !== null &&
      (!Number.isInteger(pageNumber) || Number(pageNumber) < 1 || Number(pageNumber) > MAX_MANUAL_PAGES)
    ) {
      throw new Error('A saved manual candidate page number is invalid.');
    }
    return {
      id: boundedString(item.id, 'Candidate id', 120),
      kind: item.kind as ManualCandidateKind,
      title: boundedString(item.title, 'Candidate title', 500),
      proposedText: boundedString(item.proposedText, 'Candidate text', 10_000),
      evidenceText: boundedString(item.evidenceText, 'Candidate evidence', 10_000),
      pageNumber: pageNumber as number | null,
      section: boundedString(item.section, 'Candidate section', 300),
      sourceReference: boundedString(item.sourceReference, 'Candidate source reference', 500),
      status: item.status as ManualCandidateStatus,
      possibleConflictWith: item.possibleConflictWith as string[],
    };
  });

  if (!Array.isArray(value.warnings) || value.warnings.some((warning) => typeof warning !== 'string')) {
    throw new Error('The saved manual warning list is invalid.');
  }
  if (
    value.reviewCount !== undefined &&
    (!Number.isInteger(value.reviewCount) || Number(value.reviewCount) < 0 || Number(value.reviewCount) > 100_000)
  ) {
    throw new Error('The saved manual review-version count is invalid.');
  }
  if (value.extractionMethod !== 'pdf' && value.extractionMethod !== 'text') {
    throw new Error('The saved manual extraction type is invalid.');
  }

  return {
    schemaVersion: 1,
    documentId: boundedString(value.documentId, 'Document id', 200),
    sourceFileName: boundedString(value.sourceFileName, 'Source filename', 300),
    sourceMimeType: boundedString(value.sourceMimeType, 'Source MIME type', 120),
    extractionMethod: value.extractionMethod,
    createdAt: boundedString(value.createdAt, 'Analysis date', 80),
    metadata: parseMetadata(value.metadata),
    pages,
    candidates,
    reviewCount: Number.isInteger(value.reviewCount) ? Number(value.reviewCount) : 0,
    warnings: value.warnings as string[],
  };
}

export async function extractManualPages(
  document: {
    fileName: string;
    mimeType: string;
    localUri: string;
  },
  onProgress: (progress: ManualExtractionProgress) => void,
  shouldCancel: () => boolean,
) {
  if (!FileSystem.documentDirectory) {
    throw new Error('Device document storage is not available.');
  }
  const info = await FileSystem.getInfoAsync(document.localUri);
  if (!info.exists) throw new Error('The imported source file is no longer available.');
  if (typeof info.size === 'number' && info.size > MAX_IMPORT_BYTES) {
    throw new Error('This manual is larger than the 30 MB local processing limit.');
  }

  const isPdf =
    document.mimeType === 'application/pdf' || document.fileName.toLowerCase().endsWith('.pdf');
  if (isPdf) {
    if (pdfExtractionActive) {
      throw new Error('Another PDF analysis is already running. Finish or cancel it before starting another.');
    }
    pdfExtractionActive = true;
    let closePdf: ((fileUri: string) => Promise<void>) | undefined;
    try {
      const extractor = await import('./manual-extractor');
      closePdf = extractor.closePdf;
      const pageCount = await extractor.getPdfPageCount(document.localUri);
      if (!Number.isInteger(pageCount) || pageCount < 1) {
        throw new Error('This PDF contains no readable pages.');
      }
      if (pageCount > MAX_MANUAL_PAGES) {
        throw new Error(`This PDF has more than ${MAX_MANUAL_PAGES} pages. Split it into smaller files.`);
      }
      const pages: ExtractedManualPage[] = [];
      let characters = 0;
      for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
        if (shouldCancel()) throw new ManualAnalysisCancelledError();
        const page = await extractor.extractPdfPage(document.localUri, pageNumber);
        characters += page.text.length;
        if (characters > MAX_MANUAL_TEXT_CHARACTERS) {
          throw new Error('Extracted text exceeds the 900,000-character local processing limit.');
        }
        pages.push(page);
        onProgress({ completedPages: pageNumber, totalPages: pageCount });
      }
      if (shouldCancel()) throw new ManualAnalysisCancelledError();
      return { extractionMethod: 'pdf' as const, pages };
    } finally {
      try {
        await closePdf?.(document.localUri);
      } finally {
        pdfExtractionActive = false;
      }
    }
  }

  const text = await FileSystem.readAsStringAsync(document.localUri);
  if (text.length > MAX_TEXT_FILE_CHARACTERS) {
    throw new Error('Text documents are limited to 180,000 characters for local analysis.');
  }
  if (!text.trim()) throw new Error('This text document is empty.');
  if (shouldCancel()) throw new ManualAnalysisCancelledError();
  onProgress({ completedPages: 1, totalPages: 1 });
  return {
    extractionMethod: 'text' as const,
    pages: [{ pageNumber: null, method: 'plain-text' as const, text }],
  };
}

export async function saveManualAnalysisIndex(index: ManualAnalysisIndex) {
  const directory = FileSystem.documentDirectory;
  if (!directory) throw new Error('Device document storage is not available.');
  const serialized = JSON.stringify(index);
  if (serialized.length > MAX_INDEX_CHARACTERS) {
    throw new Error('The local analysis index exceeds the 2 MB storage limit.');
  }
  const indexDirectory = `${directory}anc-uav/manual-analysis/`;
  await FileSystem.makeDirectoryAsync(indexDirectory, { intermediates: true });
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  const fileUri = `${indexDirectory}${Date.now().toString(36)}-${randomSuffix}.json`;
  await FileSystem.writeAsStringAsync(fileUri, serialized, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  return fileUri;
}

export async function loadManualAnalysisIndex(fileUri: string, expectedDocumentId?: string) {
  const info = await FileSystem.getInfoAsync(fileUri);
  if (!info.exists) throw new Error('The saved local analysis index is no longer available.');
  if (typeof info.size === 'number' && info.size > MAX_INDEX_CHARACTERS * 4) {
    throw new Error('The saved local analysis index is larger than the supported limit.');
  }
  const serialized = await FileSystem.readAsStringAsync(fileUri);
  if (serialized.length > MAX_INDEX_CHARACTERS) {
    throw new Error('The saved local analysis index exceeds the 2 MB storage limit.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(serialized) as unknown;
  } catch {
    throw new Error('The saved local analysis index is damaged and could not be opened.');
  }
  const index = validateManualAnalysisIndex(parsed);
  if (expectedDocumentId && index.documentId !== expectedDocumentId) {
    throw new Error('The saved analysis belongs to a different local manual.');
  }
  return index;
}

export async function deleteManualAnalysisIndex(fileUri?: string) {
  if (!fileUri) return;
  const info = await FileSystem.getInfoAsync(fileUri);
  if (info.exists) await FileSystem.deleteAsync(fileUri, { idempotent: true });
}
