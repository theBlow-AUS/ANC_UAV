import {
  decodeBase64ToUint8Array,
  extractDocxFromBytes,
  isDocxFile,
  isLegacyDocFile,
  MAX_DOCX_COMPRESSED_BYTES,
} from './docx-extractor';

const MAX_TEXT_VIEW_CHARACTERS = 500_000;

export const DOCX_VIEWER_NOTICE =
  'Pictures, comments, and tracked changes are not shown.';

export type DocumentViewBlock =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'list-item'; text: string }
  | { kind: 'table-row'; cells: string[] }
  | { kind: 'paragraph'; text: string };

export type LoadedLocalDocument = {
  kind: 'docx' | 'text';
  text: string;
  blocks: DocumentViewBlock[];
  notice?: string;
};

export type LocalDocumentReaderDeps = {
  platformOs: string;
  fetchImpl?: typeof fetch;
  readNativeText?: (uri: string) => Promise<string>;
  readNativeBase64?: (uri: string) => Promise<string>;
};

export function isBrowserLocalUri(uri: string): boolean {
  return /^(?:blob:|data:)/i.test(uri.trim());
}

export function parseDocumentViewBlocks(text: string): DocumentViewBlock[] {
  const blocks: DocumentViewBlock[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({ kind: 'heading', level: headingMatch[1].length, text: headingMatch[2].trim() });
      continue;
    }
    if (line.includes('  |  ')) {
      const cells = line.split(/\s+\|\s+/).map((cell) => cell.trim()).filter(Boolean);
      if (cells.length >= 2) {
        blocks.push({ kind: 'table-row', cells });
        continue;
      }
    }
    const listMatch = line.match(/^[-*•▪]\s+(.+)$/);
    if (listMatch) {
      blocks.push({ kind: 'list-item', text: listMatch[1].trim() });
      continue;
    }
    blocks.push({ kind: 'paragraph', text: line });
  }
  return blocks;
}

export async function loadLocalDocumentForViewing(
  document: {
    fileName: string;
    mimeType: string;
    localUri: string;
  },
  deps: LocalDocumentReaderDeps,
): Promise<LoadedLocalDocument> {
  if (isLegacyDocFile(document.fileName, document.mimeType)) {
    throw new Error('Legacy .doc files are not supported. Save the document as .docx or PDF before importing.');
  }

  const useBrowserReader = deps.platformOs === 'web' || isBrowserLocalUri(document.localUri);
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch;

  if (useBrowserReader) {
    if (!isBrowserLocalUri(document.localUri)) {
      throw new Error('Only local browser files (blob: or data:) can be opened in this preview.');
    }
    if (typeof fetchImpl !== 'function') {
      throw new Error('Browser file reading is not available in this environment.');
    }
  }

  if (isDocxFile(document.fileName, document.mimeType)) {
    let bytes: Uint8Array;
    if (useBrowserReader) {
      const response = await fetchImpl(document.localUri);
      if (!response.ok) {
        throw new Error('This local Word document is no longer available.');
      }
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength > MAX_DOCX_COMPRESSED_BYTES) {
        throw new Error('This Word document is larger than the 30 MB local viewing limit.');
      }
      bytes = new Uint8Array(buffer);
    } else {
      if (!deps.readNativeBase64) {
        throw new Error('Device file reading is not available.');
      }
      const base64 = await deps.readNativeBase64(document.localUri);
      bytes = decodeBase64ToUint8Array(base64);
    }

    const extracted = extractDocxFromBytes(bytes);
    const text = extracted.pages.map((page) => page.text).join('\n\n').trim();
    return {
      kind: 'docx',
      text,
      blocks: parseDocumentViewBlocks(text),
      notice: DOCX_VIEWER_NOTICE,
    };
  }

  let text: string;
  if (useBrowserReader) {
    const response = await fetchImpl(document.localUri);
    if (!response.ok) {
      throw new Error('This local text file is no longer available.');
    }
    text = await response.text();
  } else {
    if (!deps.readNativeText) {
      throw new Error('Device file reading is not available.');
    }
    text = await deps.readNativeText(document.localUri);
  }

  if (text.length > MAX_TEXT_VIEW_CHARACTERS) {
    throw new Error('This text file is larger than the local viewing limit.');
  }
  if (!text.trim()) {
    throw new Error('This local text file is empty.');
  }

  return {
    kind: 'text',
    text,
    blocks: parseDocumentViewBlocks(text),
  };
}
