import { strFromU8, unzipSync } from 'fflate';
import type { ExtractedManualPage } from '../data/types';

export const DOCX_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const MAX_DOCX_COMPRESSED_BYTES = 30 * 1024 * 1024;
export const MAX_DOCX_UNZIPPED_BYTES = 25 * 1024 * 1024;
export const MAX_DOCX_ENTRIES = 500;
export const MAX_DOCX_TEXT_CHARACTERS = 900_000;

export function isLegacyDocFile(fileName: string, mimeType = '') {
  const lower = fileName.toLowerCase().trim();
  const mime = mimeType.toLowerCase().trim();
  if (lower.endsWith('.docx') || mime === DOCX_MIME_TYPE) return false;
  return lower.endsWith('.doc') || mime === 'application/msword';
}

export function isDocxFile(fileName: string, mimeType = '') {
  const lower = fileName.toLowerCase().trim();
  const mime = mimeType.toLowerCase().trim();
  return lower.endsWith('.docx') || mime === DOCX_MIME_TYPE;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function extractInlineRuns(xmlFragment: string): string {
  // Strip self-closing empty <w:t .../> tags and replace Word tabs/line breaks before matching runs.
  const cleaned = xmlFragment
    .replace(/<w:t(?:\s[^>]*)?\/>/gi, '')
    .replace(/<w:tab(?:\s[^>]*)?\/>/gi, '\t')
    .replace(/<w:(?:br|cr)(?:\s[^>]*)?\/>/gi, '\n');

  const parts: string[] = [];
  const tokenRegex = /<w:t(?:\s[^>]*[^/])?>([\s\S]*?)<\/w:t>|(\t|\n)/gi;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(cleaned)) !== null) {
    if (match[1] !== undefined) {
      parts.push(decodeXmlEntities(match[1]));
    } else if (match[2] !== undefined) {
      parts.push(match[2]);
    }
  }
  return parts
    .join('')
    .replace(/[ \u00A0]+/g, ' ')
    .replace(/\t+/g, '  ')
    .trim();
}

function headingPrefixForParagraph(paragraphXml: string): string {
  const styleMatch = paragraphXml.match(/<w:pStyle\b[^>]*\bw:val=["']([^"']+)["']/i);
  if (!styleMatch) return '';
  const style = styleMatch[1].trim();
  const headingLevel = style.match(/^Heading\s*([1-6])$/i);
  if (headingLevel) return `${'#'.repeat(Number(headingLevel[1]))} `;
  if (/^(?:Title|Subtitle)$/i.test(style)) return '# ';
  return '';
}

function isListParagraph(paragraphXml: string): boolean {
  return /<w:numPr\b/i.test(paragraphXml);
}

function parseParagraphXml(paragraphXml: string): string {
  const text = extractInlineRuns(paragraphXml);
  if (!text) return '';
  const headingPrefix = headingPrefixForParagraph(paragraphXml);
  if (headingPrefix) {
    return `${headingPrefix}${text.replace(/\s*\n\s*/g, ' ').trim()}`;
  }
  if (isListParagraph(paragraphXml) && !/^(?:[-*•▪]|\d+[.)])\s+/.test(text)) {
    return `- ${text}`;
  }
  return text;
}

function parseTableXml(tableXml: string): string[] {
  const sanitizedTable = tableXml
    .replace(/<w:p(?:\s[^>]*)?\/>/gi, '')
    .replace(/<w:tc(?:\s[^>]*)?\/>/gi, '')
    .replace(/<w:tr(?:\s[^>]*)?\/>/gi, '');
  const rows: string[] = [];
  const rowRegex = /<w:tr(?:\s[^>]*[^/])?>[\s\S]*?<\/w:tr>/gi;
  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRegex.exec(sanitizedTable)) !== null) {
    const cells: string[] = [];
    const cellRegex = /<w:tc(?:\s[^>]*[^/])?>[\s\S]*?<\/w:tc>/gi;
    let cellMatch: RegExpExecArray | null;
    while ((cellMatch = cellRegex.exec(rowMatch[0])) !== null) {
      const cellParagraphs: string[] = [];
      const pRegex = /<w:p(?:\s[^>]*[^/])?>[\s\S]*?<\/w:p>/gi;
      let pMatch: RegExpExecArray | null;
      while ((pMatch = pRegex.exec(cellMatch[0])) !== null) {
        const txt = extractInlineRuns(pMatch[0]).replace(/\s*\n\s*/g, ' ').trim();
        if (txt) cellParagraphs.push(txt);
      }
      const cellText = cellParagraphs.join(' ').trim();
      if (cellText) cells.push(cellText);
    }
    if (cells.length >= 2) {
      rows.push(cells.join('  |  '));
    } else if (cells.length === 1) {
      rows.push(cells[0]);
    }
  }
  return rows;
}

/** Parses word/document.xml into plain text while preserving headings, list items, and table rows. */
export function parseWordDocumentXml(xml: string): string {
  const bodyMatch = xml.match(/<w:body(?:\s[^>]*[^/])?>([\s\S]*?)<\/w:body>/i);
  const rawBody = bodyMatch ? bodyMatch[1] : xml;
  // Strip self-closing empty paragraphs/tables so they cannot swallow subsequent tables or paragraphs.
  const body = rawBody
    .replace(/<w:p(?:\s[^>]*)?\/>/gi, '')
    .replace(/<w:tbl(?:\s[^>]*)?\/>/gi, '');

  const lines: string[] = [];
  // Scan top-level tables and paragraphs in document order without duplicating paragraphs inside tables.
  const blockRegex = /<w:tbl(?:\s[^>]*[^/])?>[\s\S]*?<\/w:tbl>|<w:p(?:\s[^>]*[^/])?>[\s\S]*?<\/w:p>/gi;
  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(body)) !== null) {
    const block = match[0];
    if (/^<w:tbl\b/i.test(block)) {
      const tableLines = parseTableXml(block);
      if (tableLines.length) {
        lines.push(...tableLines);
      }
    } else {
      const paragraphLine = parseParagraphXml(block);
      if (paragraphLine) lines.push(paragraphLine);
    }
  }

  return lines.join('\n').trim();
}

export function extractDocxFromBytes(bytes: Uint8Array): {
  extractionMethod: 'docx';
  pages: ExtractedManualPage[];
} {
  if (bytes.byteLength === 0) {
    throw new Error('This Word document is empty.');
  }
  if (bytes.byteLength > MAX_DOCX_COMPRESSED_BYTES) {
    throw new Error('This Word document is larger than the 30 MB local processing limit.');
  }

  let entryCount = 0;
  let totalUnzippedBytes = 0;
  let entryLimitExceeded = false;
  let sizeLimitExceeded = false;

  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, {
      filter(file) {
        entryCount += 1;
        if (entryCount > MAX_DOCX_ENTRIES) {
          entryLimitExceeded = true;
          return false;
        }
        const name = file.name.toLowerCase();
        // Ignore macros, embedded binaries, media, and external relationship targets.
        if (
          name.includes('vbaproject') ||
          name.endsWith('.bin') ||
          name.startsWith('word/media/') ||
          name.startsWith('word/embeddings/') ||
          name.endsWith('.rels')
        ) {
          return false;
        }
        if (name !== 'word/document.xml') {
          return false;
        }
        const reportedSize = typeof file.originalSize === 'number' ? file.originalSize : 0;
        totalUnzippedBytes += reportedSize;
        if (totalUnzippedBytes > MAX_DOCX_UNZIPPED_BYTES) {
          sizeLimitExceeded = true;
          return false;
        }
        return true;
      },
    });
  } catch {
    throw new Error('This Word (.docx) file could not be unzipped. Confirm it is a valid, unencrypted .docx document.');
  }

  if (entryLimitExceeded) {
    throw new Error(`This Word document exceeds the ${MAX_DOCX_ENTRIES}-entry archive safety limit.`);
  }
  if (sizeLimitExceeded) {
    throw new Error('This Word document exceeds the 25 MB unzipped safety limit.');
  }

  const docEntryKey = Object.keys(entries).find((key) => key.toLowerCase() === 'word/document.xml');
  if (!docEntryKey) {
    throw new Error('This Word (.docx) file is missing word/document.xml and could not be read.');
  }
  const docBytes = entries[docEntryKey];
  if (docBytes.byteLength > MAX_DOCX_UNZIPPED_BYTES) {
    throw new Error('This Word document exceeds the 25 MB unzipped safety limit.');
  }

  const xml = strFromU8(docBytes);
  const text = parseWordDocumentXml(xml);
  if (!text) {
    throw new Error('No readable text was found inside this Word document.');
  }
  if (text.length > MAX_DOCX_TEXT_CHARACTERS) {
    throw new Error('Extracted Word text exceeds the 900,000-character local processing limit.');
  }

  return {
    extractionMethod: 'docx',
    pages: [{ pageNumber: null, method: 'word-xml', text }],
  };
}

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function decodeBase64ToUint8Array(base64: string): Uint8Array {
  const cleaned = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  if (typeof globalThis.atob === 'function') {
    const binary = globalThis.atob(cleaned);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i += 4) {
    const c1 = BASE64_ALPHABET.indexOf(cleaned[i] ?? '');
    const c2 = BASE64_ALPHABET.indexOf(cleaned[i + 1] ?? '');
    const c3 = cleaned[i + 2] === '=' ? -1 : BASE64_ALPHABET.indexOf(cleaned[i + 2] ?? '');
    const c4 = cleaned[i + 3] === '=' ? -1 : BASE64_ALPHABET.indexOf(cleaned[i + 3] ?? '');
    if (c1 < 0 || c2 < 0) break;
    bytes.push((c1 << 2) | (c2 >> 4));
    if (c3 >= 0) {
      bytes.push(((c2 & 0x0f) << 4) | (c3 >> 2));
      if (c4 >= 0) {
        bytes.push(((c3 & 0x03) << 6) | c4);
      }
    }
  }
  return new Uint8Array(bytes);
}
