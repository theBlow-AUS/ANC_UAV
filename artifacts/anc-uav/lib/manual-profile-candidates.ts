import type {
  ExtractedManualPage,
  ManualAnalysisIndex,
  ManualPageMethod,
} from '../data/types';
import { MAX_AIRCRAFT, type Aircraft } from './aircraft';
import type { Operation, ProfileDraft } from './operating-profiles';

export type ProfileCandidateStatus = 'clear' | 'check' | 'conflict';
export type OperationScope = 'VLOS' | 'EVLOS' | 'BVLOS';
export type ProfileLimitField = 'maxHeightM' | 'peopleM' | 'verticalFt' | 'horizontalM';
export type ProfileMetaField =
  | 'reoc'
  | 'name'
  | 'label'
  | 'operationType'
  | 'customOperation'
  | 'manual'
  | 'effectiveNote';
export type ProfileTargetField = ProfileMetaField | ProfileLimitField | 'aircraft';

export type ExtractedFieldCandidate = {
  id: string;
  field: ProfileTargetField;
  operationScope: OperationScope;
  originalWording: string;
  originalValue: string | null;
  originalUnit: string | null;
  convertedValue: string | null;
  convertedUnit: 'm' | 'ft' | null;
  pageNumber: number | null;
  section: string;
  extractionMethod: ManualPageMethod | 'metadata';
  conditions: string[];
  status: ProfileCandidateStatus;
  reason: string;
  overLength?: { actual: number; max: number };
};

export type ExtractedAircraftCandidate = {
  id: string;
  name: string;
  operationScope: OperationScope;
  distanceM: number | null;
  distanceNote: string;
  originalWording: string;
  originalValue: string | null;
  originalUnit: string | null;
  convertedValue: string | null;
  pageNumber: number | null;
  section: string;
  extractionMethod: ManualPageMethod;
  conditions: string[];
  status: ProfileCandidateStatus;
  reason: string;
  referenceFrame: 'from-pilot' | 'from-home-point' | 'unspecified';
  overLength?: { field: 'name' | 'source'; actual: number; max: number };
};

export type ProfileDraftFieldSummary = {
  field: ProfileLimitField;
  suggestedValue: string;
  status: ProfileCandidateStatus | 'missing';
  reason: string;
  candidates: ExtractedFieldCandidate[];
  notedConditions: string[];
};

export type ManualProfileDraftProposal = {
  operationScope: OperationScope;
  suggestedDraft: ProfileDraft;
  metadataCandidates: Record<ProfileMetaField, ExtractedFieldCandidate>;
  limitSummaries: Record<ProfileLimitField, ProfileDraftFieldSummary>;
  aircraftCandidates: ExtractedAircraftCandidate[];
  warnings: string[];
};

export type ManualProfileExtractionResult = {
  documentId: string;
  documentTitle: string;
  isTemplateWithPlaceholders: boolean;
  placeholderFindings: string[];
  isGuidanceOrReport: boolean;
  guidanceOrReportReason: string | null;
  documentVersionConflicts: string[];
  drafts: ManualProfileDraftProposal[];
  warnings: string[];
};

const METRES_PER_FOOT = 0.3048;
const METRES_PER_KM = 1000;
const METRES_PER_NM = 1852;

const PROFILE_LIMITS_MAX = {
  reoc: 120,
  name: 80,
  label: 40,
  customOperation: 80,
  manual: 500,
  effectiveNote: 200,
  aircraftName: 48,
  aircraftSource: 120,
} as const;

const CONTENTS_DOT_LEADER = /(?:\.{3,}|(?:\.\s){3,})\s*\d{1,4}\s*$/;
const TABLE_DELIMITER = /\s{2,}|\t|\|/;
const PLACEHOLDER_PATTERN =
  /\{[A-Za-z0-9 _./-]{2,60}\}|<\s*(?:insert|enter|operator|company|reoc|date|name|model|aircraft)[^>]{0,60}>|\[\s*(?:company|operator|insert|enter|reoc|name|date|tbd|rpa)[^\]]{0,60}\]|\b(?:month\s+year|dd\/mm\/yyyy|xxxx+)\b/gi;
const EXAMPLE_OR_QUESTION_PATTERN =
  /\b(?:example\s+(?:answer|text|only|entry|scenario)|for\s+example|e\.g\.|sample\s+(?:entry|text|answer|manual)|trial\s+height|recommended\s+aircraft)\b|[☐□]|\[\s*\]|\byes\s*\/\s*no\b/i;
const GUIDANCE_OR_REPORT_PATTERN =
  /\b(?:standard\s+scenario\s+guidance|knowledge\s+guide|beyond\s+horizons|advisory\s+circular|guidance\s+material|trial\s+report|final\s+report)\b/i;
const SENTENCE_HEADING_EXCLUSION =
  /\b(?:must|shall|should|may|can|cannot|will|would|permitted|prohibited|required|maintain|exceed|exceeds|operate|operated|fly|flown|unless|except|including|where|when|if|is|are|be|not)\b/i;
const FIGURE_VALUE =
  /\b\d+(?:[.,]\d+)?\s*(?:m|metres?|meters?|ft|feet|km|nm|kt|kts|knots|kg|%|°)\b/gi;

const AERODROME_FALSE_POSITIVE =
  /\b(?:aerodrome|airport|airfield|heliport|helicopter\s+landing\s+site|hls\b|movement\s+area|runway|controlled\s+aerodrome|non-controlled\s+aerodrome)\b/i;
const VISIBILITY_OR_CLOUD_FALSE_POSITIVE =
  /\b(?:visibility|cloud\s*(?:base|clearance|ceiling)?|vmc|clear\s+of\s+cloud)\b/i;
const WILDLIFE_FALSE_POSITIVE =
  /\b(?:wildlife|whale|whales|seal|seals|penguin|penguins|bird|birds|fauna|marine\s+mammal|dolphin|nesting)\b/i;
const OBSTACLE_AVOIDANCE_FALSE_POSITIVE =
  /\b(?:obstacle[- ]avoidance|obstacle\s+sensing|anti-collision\s+sensor|return[- ]to[- ]home\s+(?:height|altitude)|rth\s+(?:height|altitude))\b/i;
const SEARCH_HEIGHT_FALSE_POSITIVE =
  /\b(?:recommended\s+search\s+height|search\s+height|search\s+altitude|typical\s+operating\s+height|patrol\s+height|40\s*[–-]\s*60\s*m)\b/i;
const EVLOS_OBSERVER_FALSE_POSITIVE =
  /\b(?:visual\s+observer|evlos\s+observer|observer\s+distance|from\s+(?:the\s+)?observer)\b/i;
const MANUFACTURER_RANGE_FALSE_POSITIVE =
  /\b(?:manufacturer\s+range|transmission\s+range|ocusync|max(?:imum)?\s+transmission|radio\s+range|spec(?:ification)?\s+range|mtow|take-?off\s+weight|maximum\s+weight)\b/i;
const RADIO_FREQ_FALSE_POSITIVE = /\b\d{3}\.\d{1,3}\s*mhz\b|\bfctaf\b|\bctaf\b/i;

const KNOWN_AIRCRAFT_PATTERN =
  /\b(DJI\s+(?:Mavic\s+Mini|Mini\s+\d+(?:\s+Pro)?|Mavic\s+\d+(?:\s+(?:Pro|Enterprise|Thermal|Zoom|E|T))?|Matrice\s+(?:M?\d+[A-Z0-9/-]*|30T|30|300\s*RTK|350\s*RTK|600(?:\s*Pro)?)|Phantom\s+\d+(?:\s+(?:Pro|RTK|Adv|Advanced))?|Inspire\s+\d+(?:\s+Pro)?|Air\s+\d+[A-Z]?|Avata\s*\d*)|Skydio\s+[A-Za-z0-9+]+|Autel\s+(?:EVO\s+[A-Za-z0-9+ ]{1,16})|Freefly\s+Alta\s+[A-Za-z0-9]+|WingtraOne(?:\s+GEN\s*II)?|SenseFly\s+eBee\s*[A-Za-z0-9]*|SwarmFarm\s+[A-Za-z0-9]+|Matrice\s+(?:M?\d+[A-Z0-9/-]*|30T|30|300\s*RTK|350\s*RTK))\b/i;

type PagePassage = {
  text: string;
  pageNumber: number | null;
  section: string;
  method: ManualPageMethod;
  isTableRow: boolean;
  operationScope: OperationScope;
};

type RawQuantity = {
  value: number;
  unit: 'm' | 'ft' | 'km' | 'nm';
  rawText: string;
  index: number;
};

export function blankProfileDraft(operationType: Operation = 'VLOS'): ProfileDraft {
  return {
    reoc: '',
    name: '',
    label: '',
    operationType,
    customOperation: '',
    manual: '',
    effectiveNote: '',
    maxHeightM: '',
    peopleM: '',
    verticalFt: '',
    horizontalM: '',
    aircraft: [],
  };
}

function isOcrMethod(method: ManualPageMethod | 'metadata') {
  return method === 'vision-ocr' || method === 'embedded-and-ocr';
}

function looksLikeHeading(line: string, nextLine?: string) {
  const text = line.trim();
  if (!text || text.length > 140) return false;
  if (CONTENTS_DOT_LEADER.test(text) || /^table of contents$/i.test(text)) return false;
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
    if (nextLine && /^[a-z]/.test(nextLine.trim())) return false;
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

function isTableRowLine(line: string) {
  const text = line.trim();
  if (!text || CONTENTS_DOT_LEADER.test(text)) return false;
  if (!TABLE_DELIMITER.test(text)) return false;
  const cols = text.split(TABLE_DELIMITER).map((c) => c.trim()).filter(Boolean);
  return cols.length >= 2 && /[a-z]/i.test(cols[0]);
}

function detectSectionScope(section: string, documentTitle: string): OperationScope {
  const heading = section.toLowerCase();
  const title = documentTitle.toLowerCase();
  if (/\bevlos\b/.test(heading)) return 'EVLOS';
  if (/\bbvlos\b/.test(heading)) return 'BVLOS';
  if (/\bevlos\b/.test(title) && !/\bvlos\b/.test(heading)) return 'EVLOS';
  if (/\bbvlos\b/.test(title) && !/\bvlos\b/.test(heading)) return 'BVLOS';
  return 'VLOS';
}

function extractPassagesFromPages(
  pages: ExtractedManualPage[],
  documentTitle: string,
): PagePassage[] {
  const passages: PagePassage[] = [];
  let carriedHeading: string | null = null;

  for (const page of pages) {
    const lines = page.text.replace(/\r\n?/g, '\n').split('\n');
    let section = carriedHeading ? `${carriedHeading} (continued)` : 'Section not identified';
    let buffer: string[] = [];

    const flush = (isTableRow = false) => {
      const text = buffer.join(' ').replace(/\s+/g, ' ').trim();
      buffer = [];
      if (!text || text.length < 6) return;
      passages.push({
        text,
        pageNumber: page.pageNumber,
        section,
        method: page.method,
        isTableRow,
        operationScope: detectSectionScope(section, documentTitle),
      });
    };

    for (let i = 0; i < lines.length; i += 1) {
      const rawLine = lines[i];
      const line = rawLine.trim();
      if (!line) {
        flush();
        continue;
      }
      if (CONTENTS_DOT_LEADER.test(line) || /^table of contents$/i.test(line)) {
        flush();
        continue;
      }
      if (looksLikeHeading(line, lines[i + 1])) {
        flush();
        carriedHeading = line.replace(/^#{1,6}\s+/, '').trim();
        section = carriedHeading;
        continue;
      }
      if (isTableRowLine(line)) {
        flush();
        buffer.push(line.replace(/\t/g, '  '));
        flush(true);
        continue;
      }
      if (/^(?:[-*•▪]|\d{1,2}[.)]|[a-z][.)])\s+/.test(line) && buffer.length) {
        flush();
      }
      buffer.push(line.replace(/\t/g, ' '));
      if (/[.!?]["')\]]?$/.test(line)) {
        flush();
      }
    }
    flush();
  }

  return passages;
}

function parseUnit(rawUnit: string): 'm' | 'ft' | 'km' | 'nm' | null {
  const unit = rawUnit.toLowerCase();
  if (unit === 'm' || unit === 'metre' || unit === 'metres' || unit === 'meter' || unit === 'meters') return 'm';
  if (unit === 'ft' || unit === 'foot' || unit === 'feet') return 'ft';
  if (unit === 'km' || unit === 'kilometre' || unit === 'kilometres' || unit === 'kilometer' || unit === 'kilometers') return 'km';
  if (unit === 'nm' || unit === 'nautical mile' || unit === 'nautical miles') return 'nm';
  return null;
}

function extractQuantities(text: string): RawQuantity[] {
  const regex = /\b(\d+(?:[.,]\d+)?)\s*(m|metres?|meters?|ft|feet|foot|km|kilometres?|kilometers?|nm|nautical\s+miles?)\b/gi;
  const results: RawQuantity[] = [];
  for (const match of text.matchAll(regex)) {
    const value = Number.parseFloat(match[1].replace(',', '.'));
    const unit = parseUnit(match[2]);
    if (!Number.isFinite(value) || value <= 0 || !unit) continue;
    results.push({
      value,
      unit,
      rawText: match[0],
      index: match.index ?? 0,
    });
  }
  return results;
}

function convertToMetres(quantity: RawQuantity, direction: 'max' | 'min'): number {
  if (quantity.unit === 'm') {
    return direction === 'max' ? Math.floor(quantity.value) : Math.ceil(quantity.value);
  }
  const exact =
    quantity.unit === 'ft'
      ? quantity.value * METRES_PER_FOOT
      : quantity.unit === 'km'
        ? quantity.value * METRES_PER_KM
        : quantity.value * METRES_PER_NM;
  return direction === 'max' ? Math.floor(exact) : Math.ceil(exact);
}

function convertToFeet(quantity: RawQuantity, direction: 'max' | 'min'): number {
  if (quantity.unit === 'ft') {
    return direction === 'max' ? Math.floor(quantity.value) : Math.ceil(quantity.value);
  }
  const metres =
    quantity.unit === 'm'
      ? quantity.value
      : quantity.unit === 'km'
        ? quantity.value * METRES_PER_KM
        : quantity.value * METRES_PER_NM;
  const exactFeet = metres / METRES_PER_FOOT;
  return direction === 'max' ? Math.floor(exactFeet) : Math.ceil(exactFeet);
}

function extractConditions(text: string): string[] {
  const conditions: string[] = [];
  const unlessMatch = text.match(/\bunless\s+[^.;]{3,90}/i);
  if (unlessMatch) conditions.push(unlessMatch[0].trim());
  const exceptMatch = text.match(/\bexcept\s+[^.;]{3,90}/i);
  if (exceptMatch) conditions.push(exceptMatch[0].trim());
  const consentMatch = text.match(/\b(?:with\s+(?:written\s+)?consent|consent\s+of\s+[^.;]{3,60}|informed\s+consent)/i);
  if (consentMatch) conditions.push(consentMatch[0].trim());
  if (/\bvertic(?:al|ally)\b[\s\S]{0,40}\bor\b[\s\S]{0,40}\bhorizont(?:al|ally)\b/i.test(text)) {
    conditions.push('or (vertical or horizontal separation)');
  }
  return Array.from(new Set(conditions));
}

function isSkippedPassage(text: string): boolean {
  PLACEHOLDER_PATTERN.lastIndex = 0;
  if (PLACEHOLDER_PATTERN.test(text)) {
    PLACEHOLDER_PATTERN.lastIndex = 0;
    return true;
  }
  PLACEHOLDER_PATTERN.lastIndex = 0;
  if (EXAMPLE_OR_QUESTION_PATTERN.test(text)) return true;
  if (/\?\s*$/.test(text.trim())) return true;
  if (RADIO_FREQ_FALSE_POSITIVE.test(text) && !/\b(?:height|altitude|agl|people|person|vertic|horizont)\b/i.test(text)) {
    return true;
  }
  return false;
}

function detectPlaceholders(pages: ExtractedManualPage[]): string[] {
  const found = new Set<string>();
  for (const page of pages) {
    PLACEHOLDER_PATTERN.lastIndex = 0;
    for (const match of page.text.matchAll(PLACEHOLDER_PATTERN)) {
      found.add(match[0].trim());
      if (found.size >= 12) return Array.from(found);
    }
  }
  return Array.from(found);
}

function detectGuidanceOrReport(index: ManualAnalysisIndex): string | null {
  const combinedHeader = `${index.metadata.manualTitle} ${index.sourceFileName} ${index.pages.slice(0, 2).map((p) => p.text.slice(0, 600)).join(' ')}`;
  const match = combinedHeader.match(GUIDANCE_OR_REPORT_PATTERN);
  if (match) {
    return `Document appears to be guidance or a report (${match[0].trim()}), not an operator's operations manual.`;
  }
  return null;
}

function detectVersionConflicts(index: ManualAnalysisIndex): string[] {
  const conflicts: string[] = [];
  const fileVersion = index.sourceFileName.match(/\bv(?:er(?:sion)?)?[ _-]?(\d+(?:\.\d+)+)\b/i)?.[1];
  const declaredVersion = index.metadata.manualVersion.match(/\b(\d+(?:\.\d+)+)\b/)?.[1];
  if (fileVersion && declaredVersion && fileVersion !== declaredVersion) {
    conflicts.push(
      `Filename version (${fileVersion}) differs from declared manual version (${declaredVersion}).`,
    );
  }

  const sopNumbers = new Set<string>();
  for (const page of index.pages.slice(0, 5)) {
    for (const match of page.text.matchAll(/\bSOP\s+(\d+(?:\.\d+){1,3})\b/gi)) {
      sopNumbers.add(match[1]);
    }
  }
  if (sopNumbers.size > 1) {
    conflicts.push(
      `Document lists conflicting SOP numbers: ${Array.from(sopNumbers).join(' and ')}.`,
    );
  }
  return conflicts;
}

function makeAircraftContentId(
  documentId: string,
  pageNumber: number | null,
  scope: OperationScope,
  name: string,
  distanceM: number | null,
  wording: string,
): string {
  const input = `${documentId}|${pageNumber ?? 'text'}|${scope}|${name.trim().toLowerCase()}|${distanceM ?? 'none'}|${wording.trim().replace(/\s+/g, ' ')}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + i), 0x01000193);
  }
  return `ac-${(h1 >>> 0).toString(36)}-${(h2 >>> 0).toString(36)}`;
}

function buildStatusAndReason(
  method: ManualPageMethod,
  convertedFromImperial: boolean,
  originalRaw: string,
  convertedText: string,
  conditions: string[],
): { status: ProfileCandidateStatus; reason: string } {
  if (isOcrMethod(method)) {
    return {
      status: 'check',
      reason: `Read via on-device OCR (${method}); compare "${originalRaw}" against the original page.`,
    };
  }
  if (convertedFromImperial) {
    return {
      status: 'check',
      reason: `Converted from ${originalRaw} to ${convertedText} (maximum rounded down / minimum rounded up).`,
    };
  }
  if (conditions.length > 0) {
    return {
      status: 'check',
      reason: `Stated with condition: ${conditions.join('; ')}.`,
    };
  }
  return {
    status: 'clear',
    reason: 'Found directly in the manual text.',
  };
}

function areEquivalentHeightValues(a: number, b: number) {
  if (a === b) return true;
  return a >= 120 && a <= 122 && b >= 120 && b <= 122;
}

function summarizeLimit(
  field: ProfileLimitField,
  candidates: ExtractedFieldCandidate[],
  notedConditions: string[],
): ProfileDraftFieldSummary {
  if (!candidates.length) {
    return {
      field,
      suggestedValue: '',
      status: 'missing',
      reason: 'No stated figure found in the manual for this limit.',
      candidates: [],
      notedConditions: Array.from(new Set(notedConditions)),
    };
  }

  const numericValues = candidates
    .map((c) => (c.convertedValue !== null ? Number.parseFloat(c.convertedValue) : Number.NaN))
    .filter((n) => Number.isFinite(n));

  let hasConflict = false;
  for (let i = 0; i < numericValues.length; i += 1) {
    for (let j = i + 1; j < numericValues.length; j += 1) {
      const a = numericValues[i];
      const b = numericValues[j];
      const same = field === 'maxHeightM' ? areEquivalentHeightValues(a, b) : a === b;
      if (!same) {
        hasConflict = true;
        break;
      }
    }
    if (hasConflict) break;
  }

  if (hasConflict) {
    const pages = Array.from(
      new Set(candidates.map((c) => (c.pageNumber !== null ? `p. ${c.pageNumber}` : 'text'))),
    ).join(', ');
    const marked = candidates.map((c) => ({
      ...c,
      status: 'conflict' as const,
      reason: `Conflicts with another figure in this manual (${pages}); neither is selected automatically.`,
    }));
    return {
      field,
      suggestedValue: '',
      status: 'conflict',
      reason: `Conflicting figures found (${pages}); review both and choose manually.`,
      candidates: marked,
      notedConditions: Array.from(new Set(notedConditions)),
    };
  }

  // Prefer a candidate that was printed directly in target units (e.g. 120 m over converted 400 ft -> 121 m)
  const preferred =
    candidates.find((c) => c.status === 'clear') ??
    candidates.find((c) => c.originalUnit === c.convertedUnit) ??
    candidates[0];

  const anyOcr = candidates.some((c) => isOcrMethod(c.extractionMethod));
  const status: ProfileCandidateStatus = anyOcr
    ? 'check'
    : preferred.status === 'clear' && notedConditions.length === 0
      ? 'clear'
      : 'check';
  const reason = anyOcr
    ? preferred.reason
    : notedConditions.length > 0 && preferred.status === 'clear'
      ? `${preferred.reason} Note: ${notedConditions[0]}`
      : preferred.reason;

  return {
    field,
    suggestedValue: preferred.convertedValue ?? '',
    status,
    reason,
    candidates,
    notedConditions: Array.from(new Set(notedConditions)),
  };
}

function makeMetaCandidate(
  field: ProfileMetaField,
  operationScope: OperationScope,
  value: string,
  maxLength: number,
  sourceDescription: string,
): ExtractedFieldCandidate {
  const trimmed = value.trim();
  const overLength = trimmed.length > maxLength ? { actual: trimmed.length, max: maxLength } : undefined;
  return {
    id: `meta-${operationScope.toLowerCase()}-${field}`,
    field,
    operationScope,
    originalWording: trimmed || '(blank)',
    originalValue: trimmed || null,
    originalUnit: null,
    convertedValue: trimmed || null,
    convertedUnit: null,
    pageNumber: null,
    section: 'Source metadata',
    extractionMethod: 'metadata',
    conditions: [],
    status: overLength ? 'check' : trimmed ? 'clear' : 'check',
    reason: overLength
      ? `${sourceDescription} is ${trimmed.length} characters, exceeding the ${maxLength}-character profile limit. Shorten it before saving.`
      : trimmed
        ? sourceDescription
        : 'Not provided in manual source details.',
    overLength,
  };
}

type AircraftTableHeaderSpec = {
  horizontalUnit: 'm' | 'ft' | 'km';
  verticalUnit: 'm' | 'ft' | null;
  referenceFrame: 'from-pilot' | 'from-home-point' | 'unspecified';
};

function parseHeaderUnit(segment: string): 'm' | 'ft' | 'km' {
  if (/\(\s*ft\s*\)|\b(?:ft|feet)\b/i.test(segment)) return 'ft';
  if (/\(\s*km\s*\)|\b(?:km|kilometres?|kilometers?)\b/i.test(segment)) return 'km';
  return 'm';
}

function parseAircraftTableHeader(line: string): AircraftTableHeaderSpec | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 220) return null;
  const hasAircraftCol = /\b(?:make\s+and\s+model|aircraft(?:\s+type|\s+model)?|rpa(?:\s+type|\s+model)?|uav(?:\s+type|\s+model)?|model)\b/i.test(trimmed);
  const hasHorizontalCol = /\b(?:horizontal|distance|range|lateral)\b/i.test(trimmed);
  if (!hasAircraftCol || !hasHorizontalCol) return null;
  // Reject prose sentences
  if (/[.!?]$/.test(trimmed) || /\b(?:must|shall|should|never|always|operate)\b/i.test(trimmed)) return null;

  const verticalIdx = trimmed.search(/\b(?:vertical|height|agl|altitude)\b/i);
  const horizontalSegment = verticalIdx >= 0 ? trimmed.slice(0, verticalIdx) : trimmed;
  const verticalSegment = verticalIdx >= 0 ? trimmed.slice(verticalIdx) : '';

  const horizontalUnit = parseHeaderUnit(horizontalSegment);
  const verticalUnit = verticalSegment
    ? (parseHeaderUnit(verticalSegment) === 'ft' ? 'ft' : 'm')
    : null;
  const referenceFrame: AircraftTableHeaderSpec['referenceFrame'] = /\bfrom\s+(?:the\s+)?pilot\b/i.test(trimmed)
    ? 'from-pilot'
    : /\bfrom\s+(?:the\s+)?home\s+point\b/i.test(trimmed)
      ? 'from-home-point'
      : 'unspecified';

  return { horizontalUnit, verticalUnit, referenceFrame };
}

function parseAircraftTableDataRow(
  line: string,
  header: AircraftTableHeaderSpec,
): { name: string; horizontal: RawQuantity; vertical: RawQuantity | null } | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 180 || CONTENTS_DOT_LEADER.test(trimmed)) return null;
  if (/[.!?]$/.test(trimmed)) return null;
  if (isSkippedPassage(trimmed)) return null;

  if (header.verticalUnit) {
    const match = trimmed.match(
      /^(.+?)(?:\s{2,}|\t|\s*\|\s*|\s+)(\d+(?:[.,]\d+)?)\s*(m|metres?|meters?|ft|feet|km)?(?:\s{2,}|\t|\s*\|\s*|\s+)(\d+(?:[.,]\d+)?)\s*(m|metres?|meters?|ft|feet)?$/i,
    );
    if (!match) return null;
    const name = match[1].replace(/[:|\t–-]+$/, '').trim();
    if (!name || name.length < 2 || !/[A-Za-z]{2,}/.test(name) || /^\d+$/.test(name)) return null;
    const hVal = Number.parseFloat(match[2].replace(',', '.'));
    const hUnit = (match[3] ? parseUnit(match[3]) : header.horizontalUnit) ?? header.horizontalUnit;
    const vVal = Number.parseFloat(match[4].replace(',', '.'));
    const vUnit = (match[5] ? parseUnit(match[5]) : header.verticalUnit) ?? header.verticalUnit;
    if (!Number.isFinite(hVal) || hVal <= 0 || !Number.isFinite(vVal) || vVal <= 0) return null;
    if (hUnit === 'nm' || vUnit === 'nm' || vUnit === 'km') return null;
    return {
      name,
      horizontal: { value: hVal, unit: hUnit, rawText: `${match[2]} ${hUnit}`, index: 0 },
      vertical: { value: vVal, unit: vUnit, rawText: `${match[4]} ${vUnit}`, index: 0 },
    };
  }

  const match = trimmed.match(
    /^(.+?)(?:\s{2,}|\t|\s*\|\s*|\s+)(\d+(?:[.,]\d+)?)\s*(m|metres?|meters?|ft|feet|km)?$/i,
  );
  if (!match) return null;
  const name = match[1].replace(/[:|\t–-]+$/, '').trim();
  if (!name || name.length < 2 || !/[A-Za-z]{2,}/.test(name) || /^\d+$/.test(name)) return null;
  const hVal = Number.parseFloat(match[2].replace(',', '.'));
  const hUnit = (match[3] ? parseUnit(match[3]) : header.horizontalUnit) ?? header.horizontalUnit;
  if (!Number.isFinite(hVal) || hVal <= 0 || hUnit === 'nm') return null;
  return {
    name,
    horizontal: { value: hVal, unit: hUnit, rawText: `${match[2]} ${hUnit}`, index: 0 },
    vertical: null,
  };
}

export function extractProfileCandidatesFromManual(
  index: ManualAnalysisIndex,
): ManualProfileExtractionResult {
  const placeholderFindings = detectPlaceholders(index.pages);
  const isTemplateWithPlaceholders = placeholderFindings.length > 0;
  const guidanceOrReportReason = detectGuidanceOrReport(index);
  const isGuidanceOrReport = guidanceOrReportReason !== null;
  const documentVersionConflicts = detectVersionConflicts(index);

  const passages = extractPassagesFromPages(index.pages, index.metadata.manualTitle);

  type ScopeBucket = {
    limits: Record<ProfileLimitField, ExtractedFieldCandidate[]>;
    notedConditions: Record<ProfileLimitField, string[]>;
    aircraft: ExtractedAircraftCandidate[];
  };

  const makeBucket = (): ScopeBucket => ({
    limits: { maxHeightM: [], peopleM: [], verticalFt: [], horizontalM: [] },
    notedConditions: { maxHeightM: [], peopleM: [], verticalFt: [], horizontalM: [] },
    aircraft: [],
  });

  const buckets: Record<OperationScope, ScopeBucket> = {
    VLOS: makeBucket(),
    EVLOS: makeBucket(),
    BVLOS: makeBucket(),
  };

  let candidateSeq = 0;
  const nextId = (prefix: string) => {
    candidateSeq += 1;
    return `${prefix}-${candidateSeq}`;
  };

  // --- 0. Structured aircraft distance & vertical height tables (handles bare numbers whose units live in column headers) ---
  {
    let carriedHeading: string | null = null;
    for (const page of index.pages) {
      const lines = page.text.replace(/\r\n?/g, '\n').split('\n');
      let section = carriedHeading ? `${carriedHeading} (continued)` : 'Section not identified';
      let activeHeader: AircraftTableHeaderSpec | null = null;

      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i].trim();
        if (!line) {
          activeHeader = null;
          continue;
        }
        if (looksLikeHeading(line, lines[i + 1])) {
          activeHeader = null;
          carriedHeading = line.replace(/^#{1,6}\s+/, '').trim();
          section = carriedHeading;
          continue;
        }
        const directHeader = parseAircraftTableHeader(line);
        if (directHeader) {
          activeHeader = directHeader;
          continue;
        }
        if (!activeHeader && lines[i + 1]) {
          const combinedHeader = parseAircraftTableHeader(`${line} ${lines[i + 1].trim()}`);
          if (combinedHeader) {
            activeHeader = combinedHeader;
            i += 1;
            continue;
          }
        }
        if (!activeHeader) continue;

        const parsedRow = parseAircraftTableDataRow(line, activeHeader);
        if (!parsedRow) {
          activeHeader = null;
          continue;
        }

        const scope = detectSectionScope(section, index.metadata.manualTitle);
        const bucket = buckets[scope];
        const distanceM = convertToMetres(parsedRow.horizontal, 'max');
        const pageTag = page.pageNumber !== null ? `PDF p. ${page.pageNumber}` : 'Text';
        const frameTag =
          activeHeader.referenceFrame === 'from-pilot'
            ? 'from pilot'
            : activeHeader.referenceFrame === 'from-home-point'
              ? 'from home point'
              : 'stated distance';
        const distanceNote = `${distanceM} m ${frameTag} (${pageTag})`;
        const nameOver =
          parsedRow.name.length > PROFILE_LIMITS_MAX.aircraftName
            ? { field: 'name' as const, actual: parsedRow.name.length, max: PROFILE_LIMITS_MAX.aircraftName }
            : undefined;
        const sourceOver =
          distanceNote.length > PROFILE_LIMITS_MAX.aircraftSource
            ? { field: 'source' as const, actual: distanceNote.length, max: PROFILE_LIMITS_MAX.aircraftSource }
            : undefined;
        const { status, reason } = buildStatusAndReason(
          page.method,
          parsedRow.horizontal.unit !== 'm',
          parsedRow.horizontal.rawText,
          `${distanceM} m`,
          [],
        );

        const alreadySeen = bucket.aircraft.find(
          (existing) => existing.name.toLowerCase() === parsedRow.name.toLowerCase(),
        );
        if (!alreadySeen || alreadySeen.distanceM !== distanceM) {
          bucket.aircraft.push({
            id: makeAircraftContentId(index.documentId, page.pageNumber, scope, parsedRow.name, distanceM, line),
            name: parsedRow.name,
            operationScope: scope,
            distanceM,
            distanceNote,
            originalWording: line,
            originalValue: String(parsedRow.horizontal.value),
            originalUnit: parsedRow.horizontal.unit,
            convertedValue: String(distanceM),
            pageNumber: page.pageNumber,
            section,
            extractionMethod: page.method,
            conditions: [],
            status: nameOver || sourceOver ? 'check' : status,
            reason:
              activeHeader.referenceFrame === 'from-pilot'
                ? `${reason} Manual specifies "from pilot" (not home point).`
                : reason,
            referenceFrame: activeHeader.referenceFrame,
            overLength: nameOver ?? sourceOver,
          });
        }

        if (parsedRow.vertical) {
          const heightM = convertToMetres(parsedRow.vertical, 'max');
          const heightStatus = buildStatusAndReason(
            page.method,
            parsedRow.vertical.unit !== 'm',
            parsedRow.vertical.rawText,
            `${heightM} m`,
            [],
          );
          bucket.limits.maxHeightM.push({
            id: nextId('height'),
            field: 'maxHeightM',
            operationScope: scope,
            originalWording: line,
            originalValue: String(parsedRow.vertical.value),
            originalUnit: parsedRow.vertical.unit,
            convertedValue: String(heightM),
            convertedUnit: 'm',
            pageNumber: page.pageNumber,
            section,
            extractionMethod: page.method,
            conditions: [],
            status: heightStatus.status,
            reason: heightStatus.reason,
          });
        }
      }
    }
  }

  for (const passage of passages) {
    const text = passage.text;
    if (isSkippedPassage(text)) continue;

    const bucket = buckets[passage.operationScope];
    const quantities = extractQuantities(text);
    const conditions = extractConditions(text);

    // --- 1. Max Height AGL ---
    if (
      !VISIBILITY_OR_CLOUD_FALSE_POSITIVE.test(text) &&
      !OBSTACLE_AVOIDANCE_FALSE_POSITIVE.test(text) &&
      !SEARCH_HEIGHT_FALSE_POSITIVE.test(text) &&
      (/\b(?:height|altitude|agl|above\s+ground\s+level|ceiling)\b/i.test(text) ||
        /\b(?:ft|feet|m|metres?|meters?)\s+high\b/i.test(text)) &&
      !/\b(?:crewed|manned|conventionally\s+piloted)\s+aircraft\b/i.test(text)
    ) {
      const heightQs = quantities.filter((q) => q.unit === 'm' || q.unit === 'ft');
      if (heightQs.length > 0) {
        // Prefer printed metric if both metric and imperial appear in the same height statement
        const metricQ = heightQs.find((q) => q.unit === 'm');
        const chosen = metricQ ?? heightQs[0];
        const convertedM = convertToMetres(chosen, 'max');
        const convertedFromImperial = chosen.unit === 'ft';
        const { status, reason } = buildStatusAndReason(
          passage.method,
          convertedFromImperial,
          chosen.rawText,
          `${convertedM} m`,
          conditions,
        );
        bucket.limits.maxHeightM.push({
          id: nextId('height'),
          field: 'maxHeightM',
          operationScope: passage.operationScope,
          originalWording: text,
          originalValue: String(chosen.value),
          originalUnit: chosen.unit,
          convertedValue: String(convertedM),
          convertedUnit: 'm',
          pageNumber: passage.pageNumber,
          section: passage.section,
          extractionMethod: passage.method,
          conditions,
          status,
          reason,
        });
      }
    }

    // --- 2. Minimum distance from uninvolved people ---
    if (
      !WILDLIFE_FALSE_POSITIVE.test(text) &&
      !OBSTACLE_AVOIDANCE_FALSE_POSITIVE.test(text) &&
      /\b(?:people|person|persons|bystander|bystanders|uninvolved)\b/i.test(text)
    ) {
      const distQs = quantities.filter((q) => q.unit === 'm' || q.unit === 'ft');
      if (distQs.length > 0) {
        const isConsentExceptionOnly =
          /\b(?:with\s+(?:written\s+|informed\s+)?consent|consent\s+of)\b/i.test(text) &&
          distQs.every((q) => convertToMetres(q, 'min') < 30);

        if (isConsentExceptionOnly) {
          const notePage = passage.pageNumber !== null ? ` (p. ${passage.pageNumber})` : '';
          bucket.notedConditions.peopleM.push(
            `Consent exception noted: ${distQs.map((q) => q.rawText).join('–')} with consent${notePage}.`,
          );
        } else {
          // If both 30 m general and 15 m consent appear in the same passage, keep general (>=30 m or first) and note consent
          const consentMentioned = /\b(?:15\s*(?:m|metres?|meters?)|15\s*[–-]\s*30\s*m)\b/i.test(text) && /\bconsent\b/i.test(text);
          if (consentMentioned) {
            const notePage = passage.pageNumber !== null ? ` (p. ${passage.pageNumber})` : '';
            bucket.notedConditions.peopleM.push(`15 m consent exception noted${notePage}.`);
          }
          const generalQ =
            distQs.find((q) => q.unit === 'm' && q.value >= 25) ??
            distQs.find((q) => q.unit === 'm') ??
            distQs[0];
          const convertedM = convertToMetres(generalQ, 'min');
          const convertedFromImperial = generalQ.unit !== 'm';
          const { status, reason } = buildStatusAndReason(
            passage.method,
            convertedFromImperial,
            generalQ.rawText,
            `${convertedM} m`,
            conditions,
          );
          bucket.limits.peopleM.push({
            id: nextId('people'),
            field: 'peopleM',
            operationScope: passage.operationScope,
            originalWording: text,
            originalValue: String(generalQ.value),
            originalUnit: generalQ.unit,
            convertedValue: String(convertedM),
            convertedUnit: 'm',
            pageNumber: passage.pageNumber,
            section: passage.section,
            extractionMethod: passage.method,
            conditions,
            status,
            reason,
          });
        }
      }
    }

    // --- 3. Vertical & Horizontal separation from crewed aircraft ---
    if (
      !AERODROME_FALSE_POSITIVE.test(text) &&
      !VISIBILITY_OR_CLOUD_FALSE_POSITIVE.test(text) &&
      !EVLOS_OBSERVER_FALSE_POSITIVE.test(text) &&
      !OBSTACLE_AVOIDANCE_FALSE_POSITIVE.test(text) &&
      /\b(?:crewed|manned|conventionally\s+piloted)\s+aircraft\b|\baircraft\s+separation\b|\bemergency\s+helicopters?\b/i.test(
        text,
      )
    ) {
      const isEmergencyHeliReduced =
        /\b(?:emergency\s+helicopters?|reduced\s+separation)\b/i.test(text) &&
        quantities.some((q) => convertToMetres(q, 'min') <= 200);
      if (isEmergencyHeliReduced) {
        const notePage = passage.pageNumber !== null ? ` (p. ${passage.pageNumber})` : '';
        bucket.notedConditions.horizontalM.push(
          `Reduced separation near emergency helicopters noted${notePage}: ${text}`,
        );
      } else {
        const verticalMatch = text.match(
          /\b(\d+(?:[.,]\d+)?)\s*(ft|feet|m|metres?|meters?)\s+vertic(?:al|ally)\b|\bvertic(?:al|ally)\s*(?:separation\s*(?:of\s*)?)?(\d+(?:[.,]\d+)?)\s*(ft|feet|m|metres?|meters?)\b/i,
        );
        if (verticalMatch) {
          const val = Number.parseFloat((verticalMatch[1] ?? verticalMatch[3]).replace(',', '.'));
          const unit = parseUnit(verticalMatch[2] ?? verticalMatch[4]);
          if (Number.isFinite(val) && unit) {
            const raw: RawQuantity = { value: val, unit, rawText: verticalMatch[0].trim(), index: 0 };
            const convertedFt = convertToFeet(raw, 'min');
            const convertedFromMetric = unit !== 'ft';
            const { status, reason } = buildStatusAndReason(
              passage.method,
              convertedFromMetric,
              `${val} ${unit}`,
              `${convertedFt} ft`,
              conditions,
            );
            bucket.limits.verticalFt.push({
              id: nextId('vertical'),
              field: 'verticalFt',
              operationScope: passage.operationScope,
              originalWording: text,
              originalValue: String(val),
              originalUnit: unit,
              convertedValue: String(convertedFt),
              convertedUnit: 'ft',
              pageNumber: passage.pageNumber,
              section: passage.section,
              extractionMethod: passage.method,
              conditions,
              status,
              reason,
            });
          }
        }

        const horizontalMatch = text.match(
          /\b(\d+(?:[.,]\d+)?)\s*(m|metres?|meters?|km|kilometres?|kilometers?|ft|feet)\s+horizont(?:al|ally)\b|\bhorizont(?:al|ally)\s*(?:separation\s*(?:of\s*)?)?(\d+(?:[.,]\d+)?)\s*(m|metres?|meters?|km|kilometres?|kilometers?|ft|feet)\b/i,
        );
        if (horizontalMatch) {
          const val = Number.parseFloat((horizontalMatch[1] ?? horizontalMatch[3]).replace(',', '.'));
          const unit = parseUnit(horizontalMatch[2] ?? horizontalMatch[4]);
          if (Number.isFinite(val) && unit) {
            const raw: RawQuantity = { value: val, unit, rawText: horizontalMatch[0].trim(), index: 0 };
            const convertedM = convertToMetres(raw, 'min');
            const convertedFromOther = unit !== 'm';
            const { status, reason } = buildStatusAndReason(
              passage.method,
              convertedFromOther,
              `${val} ${unit}`,
              `${convertedM} m`,
              conditions,
            );
            bucket.limits.horizontalM.push({
              id: nextId('horizontal'),
              field: 'horizontalM',
              operationScope: passage.operationScope,
              originalWording: text,
              originalValue: String(val),
              originalUnit: unit,
              convertedValue: String(convertedM),
              convertedUnit: 'm',
              pageNumber: passage.pageNumber,
              section: passage.section,
              extractionMethod: passage.method,
              conditions,
              status,
              reason,
            });
          }
        }
      }
    }

    // --- 4. Aircraft list & stated operational maximum distance ---
    const aircraftMatch = text.match(KNOWN_AIRCRAFT_PATTERN);
    if (
      aircraftMatch &&
      !AERODROME_FALSE_POSITIVE.test(text) &&
      !EVLOS_OBSERVER_FALSE_POSITIVE.test(text) &&
      !/\b(?:recommended\s+aircraft|example\s+aircraft|such\s+as\s+a\s+matrice)\b/i.test(text)
    ) {
      const aircraftName = aircraftMatch[1].replace(/\s+/g, ' ').trim();
      const hasManufacturerRangeOnly = MANUFACTURER_RANGE_FALSE_POSITIVE.test(text);
      const operationalDistQs = hasManufacturerRangeOnly
        ? []
        : quantities.filter((q) => {
            if (q.unit === 'nm') return false;
            // Ignore tiny obstacle-avoidance distances unless explicitly stated as from pilot/home
            const metres = convertToMetres(q, 'max');
            if (metres < 50 && !/\b(?:from\s+pilot|home\s+point|max(?:imum)?\s+distance)\b/i.test(text)) {
              return false;
            }
            return true;
          });

      const hasExplicitDistanceContext =
        passage.isTableRow ||
        /\b(?:from\s+(?:the\s+)?pilot|from\s+(?:the\s+)?home\s+point|max(?:imum)?\s+(?:operating\s+|operational\s+|vlos\s+|evlos\s+)?distance|lateral\s+distance|range\s+from\s+pilot)\b/i.test(
          `${passage.section} ${text}`,
        );

      const referenceFrame: ExtractedAircraftCandidate['referenceFrame'] = /\bfrom\s+(?:the\s+)?pilot\b/i.test(
        `${passage.section} ${text}`,
      )
        ? 'from-pilot'
        : /\bfrom\s+(?:the\s+)?home\s+point\b/i.test(`${passage.section} ${text}`)
          ? 'from-home-point'
          : 'unspecified';

      const alreadySeen = bucket.aircraft.find(
        (existing) => existing.name.toLowerCase() === aircraftName.toLowerCase(),
      );

      if (operationalDistQs.length > 0 && hasExplicitDistanceContext) {
        const chosen = operationalDistQs.find((q) => q.unit === 'm') ?? operationalDistQs[0];
        const distanceM = convertToMetres(chosen, 'max');
        const pageTag = passage.pageNumber !== null ? `PDF p. ${passage.pageNumber}` : 'Text';
        const frameTag =
          referenceFrame === 'from-pilot'
            ? 'from pilot'
            : referenceFrame === 'from-home-point'
              ? 'from home point'
              : 'stated distance';
        const distanceNote = `${chosen.rawText} ${frameTag} (${pageTag})`;
        const nameOver =
          aircraftName.length > PROFILE_LIMITS_MAX.aircraftName
            ? { field: 'name' as const, actual: aircraftName.length, max: PROFILE_LIMITS_MAX.aircraftName }
            : undefined;
        const sourceOver =
          distanceNote.length > PROFILE_LIMITS_MAX.aircraftSource
            ? { field: 'source' as const, actual: distanceNote.length, max: PROFILE_LIMITS_MAX.aircraftSource }
            : undefined;
        const { status, reason } = buildStatusAndReason(
          passage.method,
          chosen.unit !== 'm',
          chosen.rawText,
          `${distanceM} m`,
          conditions,
        );

        const nextCandidate: ExtractedAircraftCandidate = {
          id: makeAircraftContentId(index.documentId, passage.pageNumber, passage.operationScope, aircraftName, distanceM, text),
          name: aircraftName,
          operationScope: passage.operationScope,
          distanceM,
          distanceNote,
          originalWording: text,
          originalValue: String(chosen.value),
          originalUnit: chosen.unit,
          convertedValue: String(distanceM),
          pageNumber: passage.pageNumber,
          section: passage.section,
          extractionMethod: passage.method,
          conditions,
          status: nameOver || sourceOver ? 'check' : status,
          reason:
            referenceFrame === 'from-pilot'
              ? `${reason} Manual specifies "from pilot" (not home point).`
              : reason,
          referenceFrame,
          overLength: nameOver ?? sourceOver,
        };

        if (alreadySeen && alreadySeen.distanceM === null) {
          bucket.aircraft = bucket.aircraft.map((item) =>
            item.id === alreadySeen.id ? nextCandidate : item,
          );
        } else if (!alreadySeen || alreadySeen.distanceM !== distanceM) {
          bucket.aircraft.push(nextCandidate);
        }
      } else if (!alreadySeen) {
        bucket.aircraft.push({
          id: makeAircraftContentId(index.documentId, passage.pageNumber, passage.operationScope, aircraftName, null, text),
          name: aircraftName,
          operationScope: passage.operationScope,
          distanceM: null,
          distanceNote: 'Distance not found',
          originalWording: text,
          originalValue: null,
          originalUnit: null,
          convertedValue: null,
          pageNumber: passage.pageNumber,
          section: passage.section,
          extractionMethod: passage.method,
          conditions,
          status: 'check',
          reason: hasManufacturerRangeOnly
            ? 'Only manufacturer range or aircraft weight appeared; Distance not found.'
            : 'Aircraft listed without a stated maximum operational distance from home point or pilot.',
          referenceFrame: 'unspecified',
        });
      }
    }
  }

  const scopesToEmit: OperationScope[] = ['VLOS'];
  for (const extra of ['EVLOS', 'BVLOS'] as const) {
    const b = buckets[extra];
    const hasAny =
      Object.values(b.limits).some((list) => list.length > 0) || b.aircraft.length > 0;
    if (hasAny) scopesToEmit.push(extra);
  }

  const drafts: ManualProfileDraftProposal[] = scopesToEmit.map((scope) => {
    const bucket = buckets[scope];
    const limitSummaries: Record<ProfileLimitField, ProfileDraftFieldSummary> = {
      maxHeightM: summarizeLimit('maxHeightM', bucket.limits.maxHeightM, bucket.notedConditions.maxHeightM),
      peopleM: summarizeLimit('peopleM', bucket.limits.peopleM, bucket.notedConditions.peopleM),
      verticalFt: summarizeLimit('verticalFt', bucket.limits.verticalFt, bucket.notedConditions.verticalFt),
      horizontalM: summarizeLimit('horizontalM', bucket.limits.horizontalM, bucket.notedConditions.horizontalM),
    };

    const pageParts: string[] = [];
    const addPagePart = (label: string, summary: ProfileDraftFieldSummary) => {
      if (!summary.suggestedValue) return;
      const page = summary.candidates.find((c) => c.convertedValue === summary.suggestedValue)?.pageNumber;
      if (page !== null && page !== undefined) pageParts.push(`${label} p. ${page}`);
    };
    addPagePart('height', limitSummaries.maxHeightM);
    addPagePart('people', limitSummaries.peopleM);
    addPagePart('vertical', limitSummaries.verticalFt);
    addPagePart('horizontal', limitSummaries.horizontalM);

    const manualNote = [
      index.metadata.manualTitle.trim(),
      index.metadata.manualVersion.trim(),
      pageParts.length ? pageParts.join(', ') : '',
    ]
      .filter(Boolean)
      .join(' · ');

    const reocValue = index.metadata.reocLabel.trim() || index.metadata.operatorName.trim();
    const suggestedName =
      scope === 'VLOS'
        ? 'Baseline VLOS'
        : scope === 'EVLOS'
          ? 'EVLOS Operations'
          : 'BVLOS Operations';

    const metadataCandidates: Record<ProfileMetaField, ExtractedFieldCandidate> = {
      reoc: makeMetaCandidate('reoc', scope, reocValue, PROFILE_LIMITS_MAX.reoc, 'From manual ReOC / operator details'),
      name: makeMetaCandidate('name', scope, suggestedName, PROFILE_LIMITS_MAX.name, 'Suggested profile name for this operation scope'),
      label: makeMetaCandidate('label', scope, index.metadata.manualVersion, PROFILE_LIMITS_MAX.label, 'From manual revision'),
      operationType: makeMetaCandidate('operationType', scope, scope, 16, `Suggested from ${scope} manual sections`),
      customOperation: makeMetaCandidate('customOperation', scope, '', PROFILE_LIMITS_MAX.customOperation, 'Only used for CUSTOM operation type'),
      manual: makeMetaCandidate('manual', scope, manualNote, PROFILE_LIMITS_MAX.manual, 'Manual title, version, and source pages used'),
      effectiveNote: makeMetaCandidate('effectiveNote', scope, index.metadata.effectiveDateNote, PROFILE_LIMITS_MAX.effectiveNote, 'From manual effective-date note'),
    };

    const draft = blankProfileDraft(scope);
    draft.reoc = reocValue;
    draft.name = suggestedName;
    draft.label = index.metadata.manualVersion.trim();
    draft.operationType = scope;
    draft.manual = manualNote;
    draft.effectiveNote = index.metadata.effectiveDateNote.trim();
    draft.maxHeightM = limitSummaries.maxHeightM.suggestedValue;
    draft.peopleM = limitSummaries.peopleM.suggestedValue;
    draft.verticalFt = limitSummaries.verticalFt.suggestedValue;
    draft.horizontalM = limitSummaries.horizontalM.suggestedValue;

    const draftAircraft: Aircraft[] = [];
    for (const ac of bucket.aircraft) {
      if (ac.distanceM === null) continue;
      if (draftAircraft.length >= MAX_AIRCRAFT) break;
      draftAircraft.push({
        id: ac.id,
        name: ac.name,
        distanceM: ac.distanceM,
        source: ac.distanceNote,
      });
    }
    draft.aircraft = draftAircraft;

    const warnings: string[] = [];
    for (const meta of Object.values(metadataCandidates)) {
      if (meta.overLength) warnings.push(meta.reason);
    }
    if (bucket.aircraft.filter((a) => a.distanceM !== null).length > MAX_AIRCRAFT) {
      warnings.push(`More than ${MAX_AIRCRAFT} aircraft with distances were found; review and select up to ${MAX_AIRCRAFT}.`);
    }

    return {
      operationScope: scope,
      suggestedDraft: draft,
      metadataCandidates,
      limitSummaries,
      aircraftCandidates: bucket.aircraft,
      warnings,
    };
  });

  const warnings: string[] = [...documentVersionConflicts];
  if (isTemplateWithPlaceholders) {
    warnings.push(
      `Template placeholders were detected (${placeholderFindings.slice(0, 4).join(', ')}); placeholder passages were ignored.`,
    );
  }
  if (guidanceOrReportReason) {
    warnings.push(guidanceOrReportReason);
  }

  return {
    documentId: index.documentId,
    documentTitle: index.metadata.manualTitle,
    isTemplateWithPlaceholders,
    placeholderFindings,
    isGuidanceOrReport,
    guidanceOrReportReason,
    documentVersionConflicts,
    drafts,
    warnings,
  };
}

export type SourceDetailSuggestion = {
  field: 'manualTitle' | 'manualVersion' | 'effectiveDateNote';
  value: string;
  pageNumber: number | null;
  sourceLabel: string;
};

export type SourceDetailSuggestionsResult = {
  titles: SourceDetailSuggestion[];
  versions: SourceDetailSuggestion[];
  dates: SourceDetailSuggestion[];
  disagreements: string[];
};

export function extractSourceDetailSuggestions(
  index: ManualAnalysisIndex,
): SourceDetailSuggestionsResult {
  const titles: SourceDetailSuggestion[] = [];
  const versions: SourceDetailSuggestion[] = [];
  const dates: SourceDetailSuggestion[] = [];
  const seenTitle = new Set<string>();
  const seenVersion = new Set<string>();
  const seenDate = new Set<string>();

  const earlyPages = index.pages.slice(0, 6);
  for (const page of earlyPages) {
    const lines = page.text
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    // Title candidates on pages 1-2
    if ((page.pageNumber ?? 1) <= 2) {
      for (const line of lines.slice(0, 12)) {
        if (
          line.length >= 8 &&
          line.length <= 120 &&
          /\b(?:operations\s+manual|standard\s+operating\s+procedure|sop\b|rpa\s+manual|uav\s+manual|flight\s+manual|procedures?\s+manual)\b/i.test(
            line,
          ) &&
          !CONTENTS_DOT_LEADER.test(line)
        ) {
          const norm = line.toLowerCase();
          if (!seenTitle.has(norm)) {
            seenTitle.add(norm);
            titles.push({
              field: 'manualTitle',
              value: line,
              pageNumber: page.pageNumber,
              sourceLabel: page.pageNumber !== null ? `PDF p. ${page.pageNumber}` : 'Early text',
            });
          }
        }
      }
    }

    // Revision / version / SOP number candidates from headers, revision tables, and footers
    for (const line of lines) {
      const verMatch = line.match(
        /\b(?:rev(?:ision)?|version|issue|edition|sop)\s*(?:no\.?|number|#)?\s*[:.-]?\s*(v?\d+(?:\.\d+){0,3}[a-z]?)\b/i,
      );
      if (verMatch) {
        const val = verMatch[0].replace(/\s+/g, ' ').trim();
        const norm = verMatch[1].toLowerCase().replace(/^v/, '');
        if (!seenVersion.has(norm)) {
          seenVersion.add(norm);
          versions.push({
            field: 'manualVersion',
            value: val,
            pageNumber: page.pageNumber,
            sourceLabel: page.pageNumber !== null ? `PDF p. ${page.pageNumber}` : 'Document text',
          });
        }
      }

      const dateMatch = line.match(
        /\b(?:effective(?:\s+date)?|issue\s+date|date\s+of\s+issue|dated|approved(?:\s+on)?|review\s+date)\s*[:.-]?\s*(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}|[A-Za-z]{3,9}\s+\d{4}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/i,
      );
      if (dateMatch) {
        const val = dateMatch[0].replace(/\s+/g, ' ').trim();
        const norm = dateMatch[1].toLowerCase();
        if (!seenDate.has(norm)) {
          seenDate.add(norm);
          dates.push({
            field: 'effectiveDateNote',
            value: val,
            pageNumber: page.pageNumber,
            sourceLabel: page.pageNumber !== null ? `PDF p. ${page.pageNumber}` : 'Document text',
          });
        }
      }
    }
  }

  const disagreements: string[] = [];
  if (versions.length > 1) {
    disagreements.push(
      `Multiple versions found in document: ${versions
        .slice(0, 3)
        .map((v) => `${v.value} (${v.sourceLabel})`)
        .join(' vs ')}.`,
    );
  }
  if (dates.length > 1) {
    disagreements.push(
      `Multiple dates found in document: ${dates
        .slice(0, 3)
        .map((d) => `${d.value} (${d.sourceLabel})`)
        .join(' vs ')}.`,
    );
  }

  return {
    titles: titles.slice(0, 3),
    versions: versions.slice(0, 4),
    dates: dates.slice(0, 4),
    disagreements,
  };
}

export type LessRestrictiveWarning = {
  field: ProfileLimitField;
  message: string;
};

export function findLessRestrictiveWarnings(
  chosen: Partial<Record<ProfileLimitField, string>>,
  activeLimits: { maxHeightM: number; peopleM: number; verticalFt: number; horizontalM: number } | null,
): LessRestrictiveWarning[] {
  if (!activeLimits) return [];
  const warnings: LessRestrictiveWarning[] = [];
  const parsePos = (raw?: string) => {
    if (!raw || !raw.trim()) return null;
    const n = Number.parseFloat(raw.trim());
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  const maxH = parsePos(chosen.maxHeightM);
  if (maxH !== null && maxH > activeLimits.maxHeightM) {
    warnings.push({
      field: 'maxHeightM',
      message: `Less restrictive than active version: ${maxH} m exceeds current ${activeLimits.maxHeightM} m max height.`,
    });
  }
  const people = parsePos(chosen.peopleM);
  if (people !== null && people < activeLimits.peopleM) {
    warnings.push({
      field: 'peopleM',
      message: `Less restrictive than active version: ${people} m is closer to people than current ${activeLimits.peopleM} m.`,
    });
  }
  const vert = parsePos(chosen.verticalFt);
  if (vert !== null && vert < activeLimits.verticalFt) {
    warnings.push({
      field: 'verticalFt',
      message: `Less restrictive than active version: ${vert} ft is smaller than current ${activeLimits.verticalFt} ft vertical separation.`,
    });
  }
  const horiz = parsePos(chosen.horizontalM);
  if (horiz !== null && horiz < activeLimits.horizontalM) {
    warnings.push({
      field: 'horizontalM',
      message: `Less restrictive than active version: ${horiz} m is smaller than current ${activeLimits.horizontalM} m horizontal separation.`,
    });
  }
  return warnings;
}

export function buildManualReferenceNote(input: {
  manualTitle: string;
  manualVersion: string;
  fieldSources: Partial<
    Record<
      ProfileLimitField,
      { fromManualUnchanged: boolean; pageNumber: number | null }
    >
  >;
}): string {
  const labels: Record<ProfileLimitField, string> = {
    maxHeightM: 'height',
    peopleM: 'people',
    verticalFt: 'vertical',
    horizontalM: 'horizontal',
  };
  const pageRefs: string[] = [];
  for (const field of ['maxHeightM', 'peopleM', 'verticalFt', 'horizontalM'] as const) {
    const info = input.fieldSources[field];
    if (info?.fromManualUnchanged && info.pageNumber !== null) {
      pageRefs.push(`${labels[field]} p. ${info.pageNumber}`);
    }
  }
  return [
    input.manualTitle.trim(),
    input.manualVersion.trim(),
    pageRefs.length ? pageRefs.join(', ') : '',
  ]
    .filter(Boolean)
    .join(' · ')
    .slice(0, 500);
}
