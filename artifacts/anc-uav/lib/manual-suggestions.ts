import type { ExtractedManualPage } from '../data/types';
import type { AgencyFrequencyType } from './agency-frequencies';
import type { OperationType, ProcedureSituation } from './flight-procedures';

export const PROCEDURE_SAVE_CHAR_LIMIT = 4000;

export type SuggestedProcedure = {
  id: string;
  situation: ProcedureSituation;
  heading: string;
  /** null when section does not clearly state VLOS, EVLOS, or BVLOS — UI must ask, never assume VLOS. */
  operationType: OperationType | null;
  /** Plain explanation of where a detected operationType came from (e.g. "from section G - EVLOS operations, p. 13"). */
  operationTypeReason: string | null;
  exactWording: string;
  pageStart: number | null;
  pageEnd: number | null;
  /** Page range (e.g. "12–13") for PDFs, or "section: <heading>" for Word/text files without pages. */
  pageRangeLabel: string;
  /** Full text of every source page this procedure spans (never truncated to 8 lines or 1,800 chars). */
  sourcePageText: string;
  mayBeIncomplete: boolean;
  incompleteReason: string | null;
  /** True when exactWording exceeds the 4,000-character saved procedure limit. */
  exceedsSaveLimit: boolean;
  /** Lines stripped as repeated running page headers/footers on pages this procedure spans (B1). */
  strippedHeaderLines?: string[];
  /** True when a second emergency appears to start inside the same block (B4). */
  mayContainMultipleProcedures?: boolean;
  /** 'likely' for clear operational procedures, 'possible' for uncertain matches shown below (B5). */
  confidence?: 'likely' | 'possible';
};

export type SuggestedFrequency = {
  id: string;
  name: string;
  type: AgencyFrequencyType;
  value: string;
  whenToUse: string;
  pageNumber: number | null;
  /** For Word/text files without page numbers: "section: <heading>". */
  sectionLabel: string;
  sourceExcerpt: string;
};

const CONTENTS_DOT_LEADER = /(?:\.{3,}|(?:\.\s){3,})\s*\d{1,4}\s*$/;

/** Deterministic, content-based short hash (dual FNV-1a 32-bit) so IDs never depend on list position. */
export function contentHash(input: string): string {
  const norm = input.replace(/\r\n?/g, '\n').trim();
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0x9e3779b9;
  for (let i = 0; i < norm.length; i += 1) {
    const ch = norm.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + i), 0x01000193);
  }
  return `${(h1 >>> 0).toString(36)}-${(h2 >>> 0).toString(36)}`;
}

/** Normalize a line to detect repeated running headers/footers across pages (ignoring digits/dates). */
function normalizeRepeatSignature(line: string): string {
  return line
    .trim()
    .toUpperCase()
    .replace(/\b\d{1,2}\s+(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC)[A-Z]*\s+\d{2,4}\b/g, '<DATE>')
    .replace(/\d+/g, '#')
    .replace(/\s+/g, ' ');
}

/** Action/warning words that indicate a real operational step — NEVER strip as a running header/footer (B1). */
const PROTECTED_STEP_LEAD =
  /^(?:WARNING|CAUTION|NOTE|IMPORTANT|DANGER|NOTICE|REMEMBER|DO\s+NOT|NEVER|ALWAYS|IMMEDIATELY|ENSURE|MAINTAIN|KEEP|MOVE|LAND|ABORT|DESCEND|CLIMB|HOLD|STOP|CEASE|INITIATE|ACTIVATE|CHECK|CONFIRM|VERIFY|NOTIFY|REPORT|CALL|BROADCAST|TRANSMIT|MONITOR|OBSERVE|ISSUE|CONTACT|FOLLOW|RECORD|LOG|SWITCH|RETURN|ATTEMPT|IF\s+|WHEN\s+|IN\s+THE\s+EVENT)\b/i;

/** Returns true if a line looks like real procedure content and must NEVER be stripped as a running header/footer (B1). */
function isProtectedBodyLine(line: string): boolean {
  const t = line.trim();
  if (!t) return false;
  // Numbered or bulleted step (e.g. "5. Land the aircraft immediately.", "• Hold hover", "(a) Notify pilot")
  if (/^(?:step\s+)?\d{1,2}[.)]\s+\S/i.test(t)) return true;
  if (/^(?:[-*•▪●◦]|[a-z][.)]|\([a-z0-9]+\))\s+\S/i.test(t)) return true;
  // Sentence ending in a full stop
  if (/\.\s*$/.test(t)) return true;
  // Starts with an action or warning word
  if (PROTECTED_STEP_LEAD.test(t)) return true;
  return false;
}

/**
 * B2: Static page header/footer check.
 * Requires a real revision/issue/version/doc identifier (containing a digit or a single-letter code)
 * so ordinary imperative lines like "Issue broadcast" are NEVER stripped.
 */
function isStaticFooterOrHeader(line: string, normalizedDocTitle: string): boolean {
  const t = line.trim();
  if (!t) return false;
  if (/^(?:page\s+\d+(?:\s+of\s+\d+)?|\d+\s+of\s+\d+|-\s*\d+\s*-|\d{1,4})$/i.test(t)) return true;
  if (/^(?:uncontrolled\s+when\s+printed|commercial\s+in\s+confidence|controlled\s+document)/i.test(t)) return true;
  // Dated / revision / page footers such as "Date: 1 Jan 26 Revision 2.0 Page 14 of 90"
  if (/(?:^|\s)page\s+\d+\s+of\s+\d+\b/i.test(t)) return true;
  if (
    /^date\s*:\s*(?:\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})/i.test(t) &&
    (/\b(?:rev(?:ision)?|version|page|issue)\b/i.test(t) || t.length <= 45)
  ) {
    return true;
  }
  // Revision / Version / Issue / Doc line: identifier MUST contain a digit OR be a single letter code (e.g. "Issue 2", "Issue A", "Rev 2.0", "Version 1.4")
  // Never matches "Issue broadcast" or "Version check".
  const metaMatch = t.match(
    /^(?:rev(?:ision)?|version|issue|doc(?:ument)?\s*(?:no|number|id)?)\s*[:.#-]?\s*([A-Za-z0-9._-]+)(?:\s+page\s+\d+(?:\s+of\s+\d+)?)?$/i,
  );
  if (metaMatch) {
    const idToken = metaMatch[1];
    if (/\d/.test(idToken) || /^[A-Za-z]$/.test(idToken)) {
      return true;
    }
  }
  if (/^effective\s+date\s*:\s*(?:\d|[A-Za-z]{3,9}\s+\d)/i.test(t) && t.length <= 50) return true;
  if (normalizedDocTitle.length >= 6 && !isProtectedBodyLine(t)) {
    const clean = t.toUpperCase().replace(/\s+/g, ' ');
    if (clean === normalizedDocTitle) return true;
  }
  return false;
}

/** Matches chapter banner lines such as "G - EVLOS OPERATIONS" or "A - GENERAL". */
function parseChapterBanner(line: string): { code: string; title: string; raw: string } | null {
  const t = line.trim();
  const m = t.match(/^([A-Z])\s*[-–—]\s*([A-Z0-9][A-Z0-9\s/&(),'-]{2,80})$/);
  if (!m) return null;
  if (/[.!?;:]$/.test(t)) return null;
  return { code: m[1], title: m[2].trim(), raw: t };
}

/**
 * B1: Detect repeated running headers/footers conservatively by edge position (top vs bottom)
 * over neighbouring pages.
 * - Never marks protected body lines (numbered/bulleted steps, sentences ending in '.', action/warning leads).
 * - Requires a clear majority of neighbouring pages at the SAME edge position (top or bottom).
 */
function detectRunningHeadersAndFooters(pages: readonly ExtractedManualPage[]): {
  isRunningTop: (pageIndex: number, line: string) => boolean;
  isRunningBottom: (pageIndex: number, line: string) => boolean;
} {
  const topSigsPerPage: Array<Set<string>> = [];
  const bottomSigsPerPage: Array<Set<string>> = [];

  for (const page of pages) {
    const nonEmpty = page.text
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const topSet = new Set<string>();
    const bottomSet = new Set<string>();
    for (const l of nonEmpty.slice(0, 3)) {
      if (!isProtectedBodyLine(l)) {
        const sig = normalizeRepeatSignature(l);
        if (sig.length >= 4) topSet.add(sig);
      }
    }
    for (const l of nonEmpty.slice(-3)) {
      if (!isProtectedBodyLine(l)) {
        const sig = normalizeRepeatSignature(l);
        if (sig.length >= 4) bottomSet.add(sig);
      }
    }
    topSigsPerPage.push(topSet);
    bottomSigsPerPage.push(bottomSet);
  }

  const checkEdge = (sets: Array<Set<string>>, pageIndex: number, line: string): boolean => {
    if (pages.length < 3) return false;
    if (isProtectedBodyLine(line)) return false;
    const sig = normalizeRepeatSignature(line);
    if (sig.length < 4) return false;
    // Neighbouring window of up to 9 pages centered on pageIndex
    const start = Math.max(0, pageIndex - 4);
    const end = Math.min(pages.length - 1, pageIndex + 4);
    const windowSize = end - start + 1;
    let matches = 0;
    for (let i = start; i <= end; i += 1) {
      if (sets[i]?.has(sig)) matches += 1;
    }
    // Clear majority of neighbouring pages at the same edge position (e.g. >= 2 of 3, >= 3 of 4/5, >= 5 of 9)
    return matches >= 2 && matches > windowSize / 2;
  };

  return {
    isRunningTop: (pageIndex, line) => checkEdge(topSigsPerPage, pageIndex, line),
    isRunningBottom: (pageIndex, line) => checkEdge(bottomSigsPerPage, pageIndex, line),
  };
}

/** Strip Markdown heading prefixes and clean whitespace. */
export function stripMarkdownHeading(raw: string): string {
  return raw.replace(/^#{1,6}\s+/, '').replace(/\s+#+$/, '').trim();
}

type ParsedHeadingNum = { parts: number[]; hasSubDot: boolean; raw: string };

function parseLeadingHeadingNumber(line: string): ParsedHeadingNum | null {
  const m = line.trim().match(/^(\d+(?:\.\d+){0,4})\.?\s+\S/);
  if (!m) return null;
  const raw = m[1];
  const parts = raw.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => !Number.isFinite(n))) return null;
  return { parts, hasSubDot: raw.includes('.'), raw };
}

/** True when `next` is a plausible section heading following `prev` (e.g. 3.10.5 -> 3.10.6, 3.11, 4, or 3.10.5.1). */
function isPlausibleSectionFollowup(prev: number[] | null, next: number[]): boolean {
  if (!prev || prev.length === 0) return next.length >= 2 || next[0] >= 1;
  // Child section: 3.10 -> 3.10.1
  if (next.length === prev.length + 1 && prev.every((v, i) => next[i] === v) && next[next.length - 1] === 1) {
    return true;
  }
  // Sibling or ancestor increment: e.g. 3.10.5 -> 3.10.6, 3.11, 4
  for (let depth = Math.min(prev.length, next.length) - 1; depth >= 0; depth -= 1) {
    const prefixMatches = prev.slice(0, depth).every((v, i) => next[i] === v);
    if (prefixMatches && next[depth] >= prev[depth] + 1 && next[depth] <= prev[depth] + 5) {
      const tail = next.slice(depth + 1);
      if (tail.every((n) => n === 1)) return true;
    }
  }
  return false;
}

const WARNING_OR_NOTE_OR_IMPERATIVE =
  /^(?:WARNING|CAUTION|NOTE|IMPORTANT|DANGER|NOTICE|REMEMBER|DO\s+NOT|NEVER|ALWAYS|IMMEDIATELY|ENSURE|MAINTAIN|KEEP|MOVE|LAND|ABORT|DESCEND|CLIMB|HOLD|STOP|CEASE|INITIATE|ACTIVATE|CHECK|CONFIRM|VERIFY|NOTIFY|REPORT|CALL|BROADCAST|TRANSMIT|MONITOR|OBSERVE|IF\s+|WHEN\s+|IN\s+THE\s+EVENT)\b/i;

function isStepLine(line: string): { num: number | null; isBullet: boolean } | null {
  const t = line.trim();
  const numMatch = t.match(/^(?:step\s+)?(\d{1,2})[.)]\s+\S/i);
  if (numMatch) {
    // Exclude multi-level section numbers like "3.1.2 Heading"
    if (/^\d+\.\d+/.test(t)) return null;
    return { num: Number.parseInt(numMatch[1], 10), isBullet: false };
  }
  if (/^(?:[-*•▪●◦]|[a-z][.)])\s+\S/.test(t)) {
    return { num: null, isBullet: true };
  }
  return null;
}

function isHeadingLineWithContext(
  line: string,
  ctx: {
    inBlock: boolean;
    inNumberedList: boolean;
    lastStepNumber: number;
    currentHeadingNum: number[] | null;
  },
): { isHeading: boolean; headingNum: number[] | null } {
  const t = line.trim();
  if (!t || t.length > 130 || CONTENTS_DOT_LEADER.test(t)) return { isHeading: false, headingNum: null };

  // Markdown heading (# to ######) is always a heading
  if (/^#{1,6}\s+\S/.test(t)) {
    const clean = stripMarkdownHeading(t);
    const parsed = parseLeadingHeadingNumber(clean);
    return { isHeading: true, headingNum: parsed?.parts ?? null };
  }

  // Capitalised warnings, notes, and imperative action lines inside a procedure STAY inside the procedure
  if (ctx.inBlock && WARNING_OR_NOTE_OR_IMPERATIVE.test(t)) {
    return { isHeading: false, headingNum: null };
  }

  // Check numbered lines carefully
  const parsedNum = parseLeadingHeadingNumber(t);
  if (parsedNum) {
    // Multi-level section numbers (e.g. "3.10.5 Loss of Link", "4.2 Emergency Procedures")
    if (parsedNum.hasSubDot) {
      if (/[.!?]$/.test(t)) return { isHeading: false, headingNum: null };
      if (t.split(/\s+/).length > 14) return { isHeading: false, headingNum: null };
      return { isHeading: true, headingNum: parsedNum.parts };
    }

    // Single integer like "3. Move the aircraft back to VLOS and Land Immediately" or "3 NIGHT OPERATIONS"
    const n = parsedNum.parts[0];
    const remainder = t.replace(/^\d+\.?\s+/, '').trim();
    const remLetters = remainder.replace(/[^A-Za-z]/g, '');
    const isAllCapsSectionTitle =
      remLetters.length >= 4 &&
      remLetters === remLetters.toUpperCase() &&
      !/[.!?;:]$/.test(t) &&
      !WARNING_OR_NOTE_OR_IMPERATIVE.test(remainder) &&
      remainder.split(/\s+/).length <= 8;

    // Never treat numbered steps inside an open block/list as headings — EXCEPT ALL-CAPS section headings like "3 NIGHT OPERATIONS" (B3)
    if (ctx.inBlock) {
      if (isAllCapsSectionTitle && !/^\d+\.\s/.test(t)) {
        // e.g. "3 NIGHT OPERATIONS" (no dot after section digit, all caps) ALWAYS starts a new section
        return { isHeading: true, headingNum: [n] };
      }
      if (
        isAllCapsSectionTitle &&
        ctx.currentHeadingNum &&
        isPlausibleSectionFollowup(ctx.currentHeadingNum, [n])
      ) {
        return { isHeading: true, headingNum: [n] };
      }
      if (n === 1) return { isHeading: false, headingNum: null };
      if (ctx.inNumberedList && n >= ctx.lastStepNumber && n <= ctx.lastStepNumber + 4) {
        return { isHeading: false, headingNum: null };
      }
      // Only accept a top-level single integer as a new section heading if it follows the current heading number
      // AND does not look like a prose sentence/step
      if (
        ctx.currentHeadingNum &&
        isPlausibleSectionFollowup(ctx.currentHeadingNum, [n]) &&
        !/[.!?;:]$/.test(t) &&
        !WARNING_OR_NOTE_OR_IMPERATIVE.test(remainder) &&
        t.split(/\s+/).length <= 8
      ) {
        return { isHeading: true, headingNum: [n] };
      }
      return { isHeading: false, headingNum: null };
    }

    // Outside a block: accept top-level numbered section heading if short and not a sentence
    if (
      !/[.!?;:]$/.test(t) &&
      t.split(/\s+/).length <= 10 &&
      !WARNING_OR_NOTE_OR_IMPERATIVE.test(t.replace(/^\d+\.?\s+/, ''))
    ) {
      return { isHeading: true, headingNum: [n] };
    }
    return { isHeading: false, headingNum: null };
  }

  // Standalone ALL-CAPS heading (e.g. "LOSS OF LINK", "CREWED AIRCRAFT NEARBY")
  const letters = t.replace(/[^A-Za-z]/g, '');
  if (
    letters.length >= 5 &&
    letters.length <= 80 &&
    letters === letters.toUpperCase() &&
    !/[.!?;:]$/.test(t) &&
    t.split(/\s+/).length <= 10 &&
    !WARNING_OR_NOTE_OR_IMPERATIVE.test(t)
  ) {
    return { isHeading: true, headingNum: null };
  }

  // Title-case explicit procedure heading (e.g. "Helicopter entering operational area", "Loss of control link")
  if (!/[.!?;:]$/.test(t) && t.split(/\s+/).length <= 10 && /^[A-Z]/.test(t)) {
    if (classifyProcedureHeading(t, '') !== null) {
      return { isHeading: true, headingNum: null };
    }
  }

  return { isHeading: false, headingNum: null };
}

/**
 * Detect operation type STRICTLY from a single heading/chapter line.
 * Returns null if 0 or >1 operation types appear (e.g. "VLOS, EVLOS, or BVLOS" -> null).
 */
export function detectSingleOperationTypeFromHeading(heading: string): OperationType | null {
  const upper = heading.toUpperCase();
  const hasVlos = /\bVLOS\b/.test(upper);
  const hasEvlos = /\bEVLOS\b/.test(upper);
  const hasBvlos = /\bBVLOS\b/.test(upper);
  const count = Number(hasVlos) + Number(hasEvlos) + Number(hasBvlos);
  if (count !== 1) return null;
  if (hasBvlos) return 'BVLOS';
  if (hasEvlos) return 'EVLOS';
  return 'VLOS';
}

function isPrefixNumber(parent: number[], child: number[]): boolean {
  if (parent.length >= child.length) return false;
  return parent.every((v, i) => child[i] === v);
}

function classifyProcedureHeading(heading: string, bodyPreview: string): { situation: ProcedureSituation; title: string } | null {
  const h = stripMarkdownHeading(heading);
  const hLower = h.toLowerCase();
  const combined = `${hLower} ${bodyPreview.slice(0, 300).toLowerCase()}`;

  // Radio scripts first (explicit phraseology / broadcast wording)
  if (/\b(?:traffic\s+avoidance|crewed\s+aircraft|manned\s+aircraft)\b/.test(hLower) && /\b(?:script|broadcast|phraseology|call|transmit)\b/.test(combined)) {
    return { situation: 'traffic_avoidance_script', title: h };
  }
  if (/\b(?:radio\s+(?:script|call|phraseology|broadcast)|ctaf\s+(?:broadcast|call)|standard\s+(?:broadcast|phraseology))\b/.test(hLower)) {
    if (/\b(?:traffic\s+avoidance|crewed\s+aircraft|conflict)\b/.test(combined)) {
      return { situation: 'traffic_avoidance_script', title: h };
    }
    return { situation: 'other_radio_script', title: h };
  }

  // Voice comms loss (including helicopter radio comms, crew intercom, ATC/tower) — keep strictly separate from control link!
  if (/\b(?:loss\s+of\s+(?:voice\s+)?(?:comm(?:unication)?s?|radio|helicopter\s+comm(?:unication)?s?)|lost\s+(?:comm(?:unication)?s?|radio|contact)|radio\s+failure|comms?\s+failure|intercom\s+failure)\b/i.test(h)) {
    if (/\b(?:c2|command\s+and\s+control|rc\s+link|control\s+link|data\s+link)\b/i.test(h) && !/\b(?:radio|intercom|voice|atc|tower|helicopter)\b/i.test(h)) {
      return { situation: 'fly_away_lost_link', title: h };
    }
    return { situation: 'loss_of_comms', title: h };
  }

  // Control link / data link / C2 / fly-away (B1: LOSS OF LINK, LINK LOSS, LOSS OF DATA LINK, LOSS OF CONTROL LINK, LOSS OF C2)
  if (
    /\b(?:fly[- ]?away|lost\s+(?:c2|command|control|rc|data)?\s*link|loss\s+of\s+(?:data\s+|control\s+|c2\s+|command\s+|rc\s+)?link|link\s+loss|loss\s+of\s+c2|loss\s+of\s+control|uncontrolled\s+flight)\b/i.test(h)
  ) {
    return { situation: 'fly_away_lost_link', title: h };
  }

  // Crewed aircraft nearby / airspace conflict (B1: Helicopter entering operational area, Aircraft entering the operating area, Deconfliction with crewed aircraft)
  if (
    /\b(?:crewed\s+aircraft|manned\s+aircraft|conventionally\s+piloted|approaching\s+aircraft|deconfliction\s+with\s+(?:crewed|manned)?\s*aircraft|(?:helicopter|aircraft)\s+entering\s+(?:the\s+)?(?:operational|operating|flight)\s+area|aircraft\s+(?:in\s+the\s+vicinity|nearby|conflict|intrusion)|traffic\s+avoidance)\b/i.test(h)
  ) {
    return { situation: 'crewed_aircraft_nearby', title: h };
  }

  return null;
}

function checkCompleteness(params: {
  lines: string[];
  joined: string;
  endedAtPageBreak: boolean;
  nextLineAfterCut: string | null;
}): { mayBeIncomplete: boolean; reason: string | null; exceedsSaveLimit: boolean } {
  const { lines, joined, endedAtPageBreak, nextLineAfterCut } = params;
  if (!joined) return { mayBeIncomplete: true, reason: 'Check: may be incomplete (procedure text appears empty).', exceedsSaveLimit: false };

  const exceedsSaveLimit = joined.length > PROCEDURE_SAVE_CHAR_LIMIT;
  if (exceedsSaveLimit) {
    return {
      mayBeIncomplete: true,
      reason: `Check: may be incomplete (this procedure is ${joined.length.toLocaleString()} characters, which exceeds the ${PROCEDURE_SAVE_CHAR_LIMIT.toLocaleString()}-character saved wording limit — edit or shorten after checking your manual).`,
      exceedsSaveLimit: true,
    };
  }

  // Trailing connector or unfinished list prompt
  if (/(?:\b(?:continue\s+to|proceed\s+to|refer\s+to|as\s+follows|following|and|or|then|if|when|until|to|with)\s*[,;:]?|[;:])$/i.test(joined)) {
    return {
      mayBeIncomplete: true,
      reason: 'Check: may be incomplete (text ends on a connector or before a list finishes).',
      exceedsSaveLimit: false,
    };
  }

  // Check numbered step continuity (missing start or skipped steps)
  const stepNums: number[] = [];
  for (const line of lines) {
    const step = isStepLine(line);
    if (step?.num !== null && step?.num !== undefined) stepNums.push(step.num);
  }
  if (stepNums.length >= 1 && stepNums[0] > 1) {
    return {
      mayBeIncomplete: true,
      reason: `Check: may be incomplete (numbered steps start at ${stepNums[0]} instead of 1).`,
      exceedsSaveLimit: false,
    };
  }
  if (stepNums.length >= 2) {
    for (let i = 1; i < stepNums.length; i += 1) {
      if (stepNums[i] > stepNums[i - 1] + 1) {
        return {
          mayBeIncomplete: true,
          reason: `Check: may be incomplete (numbered steps jump from ${stepNums[i - 1]} to ${stepNums[i]}).`,
          exceedsSaveLimit: false,
        };
      }
    }
  }

  // Next line after cut looks like a step
  if (nextLineAfterCut && isStepLine(nextLineAfterCut) !== null) {
    return {
      mayBeIncomplete: true,
      reason: 'Check: may be incomplete (the next line after this section looks like a continuing step).',
      exceedsSaveLimit: false,
    };
  }

  // Ended at a page break with an unread page or end of extracted pages
  if (endedAtPageBreak) {
    return {
      mayBeIncomplete: true,
      reason: 'Check: may be incomplete (procedure reaches the end of the extracted page range).',
      exceedsSaveLimit: false,
    };
  }

  return { mayBeIncomplete: false, reason: null, exceedsSaveLimit: false };
}

/**
 * B5 + Phase 7 A5: Detect non-procedure contexts (training syllabuses, assessment checklists,
 * abbreviation/acronym lists, contents pages, applicant guidance, Yes/No form lines, and
 * sentence/diagram fragments) so they are excluded or downgraded to 'possible'.
 */
function assessNonProcedureContext(params: {
  heading: string;
  body: string;
  pageText: string;
  prevLine?: string | null;
}): 'exclude' | 'possible' | 'likely' {
  const { heading, body, pageText, prevLine } = params;
  const h = stripMarkdownHeading(heading);
  const pageUpper = pageText.toUpperCase();

  // 1. Abbreviation / glossary / acronym entry (e.g. "CPA Conventionally Piloted Aircraft")
  if (/^[A-Z]{2,6}\s+[A-Z][a-z]+(?:\s+[A-Za-z]+){1,6}$/.test(h)) return 'exclude';
  if (/\b(?:ABBREVIATIONS|ACRONYMS|GLOSSARY|DEFINITIONS|TABLE\s+OF\s+CONTENTS)\b/.test(pageUpper)) {
    const lines = pageText.split('\n').map((l) => l.trim()).filter(Boolean);
    const abbrLines = lines.filter((l) => /^[A-Z0-9/]{2,8}\s+[-–—:]?\s*[A-Z][a-z]/.test(l)).length;
    const tocLines = lines.filter((l) => CONTENTS_DOT_LEADER.test(l) || /\s+\d{1,3}\s*$/.test(l)).length;
    if (abbrLines >= 3 || tocLines >= 4) return 'exclude';
  }

  // 2. Training syllabus / assessment checklist pages
  const isTrainingPage =
    /\b(?:TRAINING\s+SYLLABUS|PRACTICAL\s+ASSESSMENT|ASSESSMENT\s+CHECKLIST|COMPETENCY\s+CHECKLIST|FLIGHT\s+TEST\s+CHECKLIST|TRAINING\s+CHECKLIST|THEORY\s+SYLLABUS|COURSE\s+SYLLABUS)\b/.test(
      pageUpper,
    );
  const hasAssessmentMarkers =
    /\b(?:pass\s*\/\s*fail|competent\s*\/\s*not\s+yet\s+competent|\bnyc\b|trainee\s+(?:must|shall|can|demonstrates)|student\s+(?:must|shall|demonstrates)|candidate\s+(?:must|shall|demonstrates)|instructor\s+sign[- ]?off|\[[ xX]?\]|☐)\b/i.test(
      body,
    );
  if (isTrainingPage || hasAssessmentMarkers) return 'exclude';

  // 3. Phase 7 A5: Guidance for applicants (e.g. "The applicant should detail the procedures that will be followed if...")
  const applicantGuidance =
    /\b(?:the\s+applicant\s+(?:should|must|shall|will)|applicants?\s+should\s+(?:detail|describe|specify|include|state|outline)|(?:should|must)\s+detail\s+the\s+procedures?\s+that\s+will\s+be\s+followed|insert\s+(?:operator|your)\s+procedures?|describe\s+the\s+procedures?\s+that\s+will\s+be\s+followed)\b/i;
  if (applicantGuidance.test(h) || applicantGuidance.test(body)) return 'exclude';

  // 4. Phase 7 A5: Wrapped line of a form or checklist followed by Yes/No answers
  const bodyLines = body.split('\n').map((l) => l.trim()).filter(Boolean);
  const yesNoLines = bodyLines.filter((l) => /\b(?:yes\s*\/\s*no|y\s*\/\s*n|yes\s+no(?:\s+n\/a)?)\b/i.test(l)).length;
  if (yesNoLines >= 1 && (yesNoLines >= bodyLines.length / 2 || /\b(?:yes\s*\/\s*no|tick\s+box|date\s+completed\s*:|signature\s*:)\b/i.test(body))) {
    return 'exclude';
  }

  // 5. Phase 7 A5: Fragment of a diagram or sentence read as a heading
  const isNumberedHeading = /^\d+(?:\.\d+)*\.?\s+\S/.test(h);
  const lettersOnly = h.replace(/[^A-Za-z]/g, '');
  const isAllCapsHeading = lettersOnly.length >= 4 && lettersOnly === lettersOnly.toUpperCase();
  const startsLikeFragment = /^(?:\.{2,}|…|[a-z])/.test(h);
  const endsLikeFragment =
    /\b(?:the|a|an|of|in|on|at|to|for|via|with|by|from|and|or|if|when|normal|standard|following|as|into|onto|that|which)\s*$/i.test(
      h,
    );
  const continuesPrevLine =
    Boolean(prevLine) &&
    !isNumberedHeading &&
    !isAllCapsHeading &&
    !/[.!?:;]\s*$/.test(prevLine!.trim()) &&
    prevLine!.trim().length >= 20 &&
    /[a-z]\s*$/.test(prevLine!.trim());

  const hasActionVerb =
    /\b(?:land|descend|climb|hold|return|rth|notify|call|broadcast|transmit|monitor|check|switch|move|maintain|cease|abort|activate|initiate|give\s+way|clear|alert|remain|attempt|contact|follow|recall|issue)\b/i.test(
      body,
    );
  const avgLineLen = bodyLines.reduce((sum, l) => sum + l.length, 0) / Math.max(1, bodyLines.length);
  const looksLikeShortLabels = !hasActionVerb && avgLineLen < 28;

  if (startsLikeFragment || endsLikeFragment || continuesPrevLine) {
    if (looksLikeShortLabels || !hasActionVerb) return 'exclude';
    return 'possible';
  }

  // 6. Non-imperative short snippet without flight-crew instruction -> possible
  if (!hasActionVerb && bodyLines.length <= 3) return 'possible';

  return 'likely';
}

/**
 * B4: Detect when a second distinct emergency starts mid-block without a clean heading break.
 */
function hasEmbeddedSecondEmergency(lines: string[], primarySituation: ProcedureSituation): boolean {
  if (lines.length < 3) return false;
  const secondaryEmergencyStart =
    /^(?:observer\s+loss\s+of|loss\s+of\s+(?:flight\s+data|telemetry|gps|gnss|video|power|battery|motor|control|link|comm)|fly[- ]?away|battery\s+(?:fire|failure|low)|engine\s+failure|motor\s+failure|crewed\s+aircraft\s+entering|helicopter\s+entering|intrusion\s+of\s+crewed)/i;
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i].trim();
    // Skip normal numbered continuation steps
    if (/^\d+[.)]\s+/.test(line)) continue;
    if (secondaryEmergencyStart.test(line)) {
      const sub = classifyProcedureHeading(line, '');
      if (!sub || sub.situation !== primarySituation || line.length <= 80) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Extract whole procedures across pages (preserving step order, triggers, conditions, warnings, and headings).
 * Strips repeated running headers and footers conservatively, never truncates silently, and assigns content-based IDs.
 * Returns [] when none are found — never invents wording.
 */
export function extractProcedureSuggestions(
  pages: readonly ExtractedManualPage[],
  documentTitle = '',
  documentId = '',
  totalPdfPages?: number | null,
): SuggestedProcedure[] {
  const running = detectRunningHeadersAndFooters(pages);
  const normalizedDocTitle = stripMarkdownHeading(documentTitle).toUpperCase().replace(/\s+/g, ' ');

  type ParentSection = { heading: string; num: number[]; opType: OperationType; page: number | null };
  type ChapterContext = { code: string; raw: string; opType: OperationType | null; page: number | null };
  type Block = {
    heading: string;
    headingNum: number[] | null;
    opType: OperationType | null;
    opTypeReason: string | null;
    lines: string[];
    pages: number[];
    pageTexts: Map<number | string, string>;
    strippedHeaderLines: Set<string>;
    prevLine: string | null;
    nextLineAfterCut: string | null;
    endedAtLastPageEdge: boolean;
  };

  const blocks: Block[] = [];
  let current: Block | null = null;
  let lastNonEmptyLine: string | null = null;
  let inNumberedList = false;
  let lastStepNumber = 0;
  let parentStack: ParentSection[] = [];
  let activeChapter: ChapterContext | null = null;

  const flush = (nextLineAfterCut: string | null, endedAtLastPageEdge = false) => {
    if (!current || current.lines.length === 0) {
      current = null;
      inNumberedList = false;
      lastStepNumber = 0;
      return;
    }
    current.nextLineAfterCut = nextLineAfterCut;
    current.endedAtLastPageEdge = endedAtLastPageEdge;
    blocks.push(current);
    current = null;
    inNumberedList = false;
    lastStepNumber = 0;
  };

  const lastPageNumber = pages.length > 0 ? pages[pages.length - 1].pageNumber : null;

  for (let pIdx = 0; pIdx < pages.length; pIdx += 1) {
    const page = pages[pIdx];
    const pageNum = page.pageNumber;
    const pageKey: number | string = pageNum !== null ? pageNum : `section-${pIdx + 1}`;
    const rawLines = page.text.replace(/\r\n?/g, '\n').split('\n');
    const nonEmptyIndices: number[] = [];
    for (let i = 0; i < rawLines.length; i += 1) {
      if (rawLines[i].trim()) nonEmptyIndices.push(i);
    }
    const topEdgeSet = new Set(nonEmptyIndices.slice(0, 3));
    const bottomEdgeSet = new Set(nonEmptyIndices.slice(-3));
    const pageStripped = new Set<string>();

    for (let i = 0; i < rawLines.length; i += 1) {
      const line = rawLines[i].trim();
      if (!line || CONTENTS_DOT_LEADER.test(line)) continue;

      const isTopEdge = topEdgeSet.has(i);
      const isBottomEdge = bottomEdgeSet.has(i);
      const isRunningEdge =
        (isTopEdge && running.isRunningTop(pIdx, line)) ||
        (isBottomEdge && running.isRunningBottom(pIdx, line));

      // Check chapter banners (e.g. "G - EVLOS OPERATIONS") — update chapter context AND strip from body!
      const chapter = parseChapterBanner(line);
      if (chapter) {
        const chapterOp = detectSingleOperationTypeFromHeading(chapter.raw);
        if (!activeChapter || activeChapter.code !== chapter.code) {
          if (activeChapter && activeChapter.raw !== chapter.raw) {
            parentStack = [];
          }
          activeChapter = { code: chapter.code, raw: chapter.raw, opType: chapterOp, page: pageNum };
        } else if (chapterOp && !activeChapter.opType) {
          activeChapter.opType = chapterOp;
        }
        if (isTopEdge || isBottomEdge || isRunningEdge) {
          pageStripped.add(line);
          if (current) current.strippedHeaderLines.add(line);
          continue;
        }
        flush(null);
        continue;
      }

      // Strip running headers/footers at page edges and static footers anywhere (B1, B2)
      if (isRunningEdge || isStaticFooterOrHeader(line, normalizedDocTitle)) {
        pageStripped.add(line);
        if (current) current.strippedHeaderLines.add(line);
        continue;
      }

      const headingCheck = isHeadingLineWithContext(line, {
        inBlock: Boolean(current),
        inNumberedList,
        lastStepNumber,
        currentHeadingNum: current?.headingNum ?? null,
      });

      // B4: A line directly after a matched procedure heading with NO body between is a step, not a replacement heading,
      // unless it is a clear numbered section heading (e.g. "3.2 ...") or ALL-CAPS heading.
      const isImmediateStepAfterHeading =
        headingCheck.isHeading &&
        current !== null &&
        current.lines.length === 0 &&
        classifyProcedureHeading(current.heading, '') !== null &&
        headingCheck.headingNum === null &&
        line.replace(/[^A-Za-z]/g, '') !== line.replace(/[^A-Za-z]/g, '').toUpperCase();

      if (headingCheck.isHeading && !isImmediateStepAfterHeading) {
        const cleanHeading = stripMarkdownHeading(line);
        const hNum = headingCheck.headingNum;

        if (hNum) {
          parentStack = parentStack.filter((p) => isPrefixNumber(p.num, hNum));
        } else if (!current) {
          parentStack = [];
        }

        let resolvedOp: OperationType | null = null;
        let resolvedReason: string | null = null;

        const ownOp = detectSingleOperationTypeFromHeading(cleanHeading);
        if (ownOp) {
          resolvedOp = ownOp;
          resolvedReason = pageNum !== null ? `from heading ${cleanHeading}, p. ${pageNum}` : `from heading ${cleanHeading}`;
          if (hNum) {
            parentStack.push({ heading: cleanHeading, num: hNum, opType: ownOp, page: pageNum });
          }
        } else if (parentStack.length > 0) {
          const nearestParent = parentStack[parentStack.length - 1];
          resolvedOp = nearestParent.opType;
          resolvedReason =
            nearestParent.page !== null
              ? `from section ${nearestParent.heading}, p. ${nearestParent.page}`
              : `from section ${nearestParent.heading}`;
        } else if (activeChapter?.opType) {
          resolvedOp = activeChapter.opType;
          resolvedReason =
            activeChapter.page !== null
              ? `from section ${activeChapter.raw}, p. ${activeChapter.page}`
              : `from section ${activeChapter.raw}`;
        }

        flush(line);
        current = {
          heading: cleanHeading,
          headingNum: hNum,
          opType: resolvedOp,
          opTypeReason: resolvedReason,
          lines: [],
          pages: pageNum !== null ? [pageNum] : [],
          pageTexts: new Map([[pageKey, page.text]]),
          strippedHeaderLines: new Set(pageStripped),
          prevLine: lastNonEmptyLine,
          nextLineAfterCut: null,
          endedAtLastPageEdge: false,
        };
        lastNonEmptyLine = line;
        continue;
      }

      if (current) {
        const step = isStepLine(line);
        if (step?.num !== null && step?.num !== undefined) {
          inNumberedList = true;
          lastStepNumber = step.num;
        }
        current.lines.push(line);
        if (pageNum !== null && !current.pages.includes(pageNum)) {
          current.pages.push(pageNum);
        }
        if (!current.pageTexts.has(pageKey)) {
          current.pageTexts.set(pageKey, page.text);
        }
      }
      lastNonEmptyLine = line;
    }
  }

  const hasUnreadAfterLast =
    typeof totalPdfPages === 'number' &&
    lastPageNumber !== null &&
    lastPageNumber < totalPdfPages;
  flush(null, hasUnreadAfterLast);

  const suggestions: SuggestedProcedure[] = [];
  const seenIds = new Set<string>();

  for (const block of blocks) {
    const body = block.lines.join('\n').trim();
    if (body.length < 20) continue;
    const matched = classifyProcedureHeading(block.heading, body);
    if (!matched) continue;

    // B5: Filter out training syllabuses, assessment checklists, abbreviation lists, and contents pages
    const combinedPageText = Array.from(block.pageTexts.values()).join('\n');
    const contextKind = assessNonProcedureContext({
      heading: matched.title,
      body,
      pageText: combinedPageText,
      prevLine: block.prevLine,
    });
    if (contextKind === 'exclude') continue;

    const pageStart = block.pages.length ? Math.min(...block.pages) : null;
    const pageEnd = block.pages.length ? Math.max(...block.pages) : null;
    const pageRangeLabel =
      pageStart === null
        ? `section: ${matched.title}`
        : pageEnd !== null && pageEnd !== pageStart
          ? `${pageStart}–${pageEnd}`
          : String(pageStart);

    const completeness = checkCompleteness({
      lines: block.lines,
      joined: body,
      endedAtPageBreak: block.endedAtLastPageEdge,
      nextLineAfterCut: block.nextLineAfterCut,
    });

    const multipleProcs = hasEmbeddedSecondEmergency(block.lines, matched.situation);
    const mayBeIncomplete = completeness.mayBeIncomplete || multipleProcs;
    const incompleteReason = multipleProcs
      ? completeness.reason
        ? `${completeness.reason} Check: may contain more than one procedure.`
        : 'Check: may contain more than one procedure.'
      : completeness.reason;

    const sourcePageText = Array.from(block.pageTexts.entries())
      .sort((a, b) => {
        if (typeof a[0] === 'number' && typeof b[0] === 'number') return a[0] - b[0];
        return String(a[0]).localeCompare(String(b[0]));
      })
      .map(([p, txt]) => (typeof p === 'number' ? `--- Page ${p} ---\n${txt}` : `--- ${matched.title} ---\n${txt}`))
      .join('\n\n');

    const baseId = `proc-${contentHash(`${documentId}|${pageRangeLabel}|${matched.title}|${body}`)}`;
    let id = baseId;
    let suffix = 2;
    while (seenIds.has(id)) {
      id = `${baseId}-${suffix}`;
      suffix += 1;
    }
    seenIds.add(id);

    suggestions.push({
      id,
      situation: matched.situation,
      heading: matched.title,
      operationType: block.opType,
      operationTypeReason: block.opTypeReason,
      exactWording: body,
      pageStart,
      pageEnd,
      pageRangeLabel,
      sourcePageText: sourcePageText || body,
      mayBeIncomplete,
      incompleteReason,
      exceedsSaveLimit: completeness.exceedsSaveLimit,
      strippedHeaderLines: Array.from(block.strippedHeaderLines),
      mayContainMultipleProcedures: multipleProcs,
      confidence: contextKind,
    });
  }

  return suggestions;
}

// --- FREQUENCY SUGGESTIONS ---

const CONTROL_OR_VIDEO_CONTEXT =
  /\b(?:control\s*link|c2\s*link|rc\s*link|video\s*(?:link|downlink|feed|tx|rx)|telemetry|ocusync|lightbridge|ism\s+band|ghz|433\s*mhz|900\s*mhz|915\s*mhz|2\.4\s*ghz|5\.8\s*ghz|1\.2\s*ghz|1\.3\s*ghz)\b/i;
const PHRASEOLOGY_EXAMPLE_CONTEXT =
  /\b(?:example\s*(?:call|broadcast|transmission|phraseology|only|:)|sample\s*(?:call|broadcast|wording|phraseology|script)|for\s+example|e\.g\.|phraseology\s+table|all\s+stations\s+\[|\[location\]|\[callsign\])\b/i;
const PHONE_OR_ARN_OR_SECTION_CONTEXT =
  /\b(?:phone|telephone|mobile|fax|call\s+0|arn\b|aviation\s+reference|section\s+\d|clause\s+\d|appendix\s+\d|figure\s+\d|table\s+\d)\b/i;

function inferAviationFrequencyType(line: string): AgencyFrequencyType {
  const lower = line.toLowerCase();
  if (/\bfctaf\b|fire\s+ctaf/i.test(lower)) return 'fctaf';
  if (/\bctaf\b/i.test(lower)) return 'ctaf';
  if (/\bair[- ]to[- ]air\b/i.test(lower)) return 'air_to_air';
  if (/\bair[- ]to[- ]ground\b/i.test(lower)) return 'air_to_ground';
  if (/\bcompany\b/i.test(lower)) return 'company';
  return 'air_to_air';
}

function cleanFrequencyName(line: string, valueToken: string, fallback: string): string {
  const before = line.split(valueToken)[0]?.replace(/[:|\t–-]+$/, '').trim() ?? '';
  if (before.length >= 3 && before.length <= 64 && !/^\d+(\.\d+)*$/.test(before)) {
    return before.replace(/^[-*•▪]\s*/, '').trim();
  }
  return fallback;
}

/**
 * Suggest standing agency frequencies from extracted manual pages with content-based IDs.
 * Strictly rejects control-link/video frequencies, phone numbers, ARNs, section numbers,
 * and example frequencies inside phraseology tables.
 */
export function extractFrequencySuggestions(
  pages: readonly ExtractedManualPage[],
  documentTitle = '',
  documentId = '',
): SuggestedFrequency[] {
  const running = detectRunningHeadersAndFooters(pages);
  const normalizedDocTitle = stripMarkdownHeading(documentTitle).toUpperCase().replace(/\s+/g, ' ');
  const results: SuggestedFrequency[] = [];
  const seen = new Set<string>();
  let activeHeading = '';

  for (let pIdx = 0; pIdx < pages.length; pIdx += 1) {
    const page = pages[pIdx];
    const lines = page.text.replace(/\r\n?/g, '\n').split('\n');
    let inPhraseologyTable = false;

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i].trim();
      if (!line || CONTENTS_DOT_LEADER.test(line)) continue;
      if (
        running.isRunningTop(pIdx, line) ||
        running.isRunningBottom(pIdx, line) ||
        isStaticFooterOrHeader(line, normalizedDocTitle)
      ) {
        continue;
      }

      const hCheck = isHeadingLineWithContext(line, {
        inBlock: false,
        inNumberedList: false,
        lastStepNumber: 0,
        currentHeadingNum: null,
      });
      if (hCheck.isHeading) {
        activeHeading = stripMarkdownHeading(line);
        inPhraseologyTable = /\b(?:phraseology|sample\s+radio|example\s+(?:radio|broadcast|calls?)|radio\s+scripts?)\b/i.test(activeHeading);
        continue;
      }

      if (/\b(?:phraseology\s*\|\s*example|situation\s*\|\s*example\s+call|example\s+broadcast)\b/i.test(line)) {
        inPhraseologyTable = true;
        continue;
      }

      if (inPhraseologyTable) continue;
      if (CONTROL_OR_VIDEO_CONTEXT.test(line)) continue;
      if (PHRASEOLOGY_EXAMPLE_CONTEXT.test(line)) continue;

      const sectionLabel =
        page.pageNumber !== null
          ? `p. ${page.pageNumber}`
          : activeHeading
            ? `section: ${activeHeading}`
            : 'section: Manual text';

      // 1. VHF aviation voice frequencies (118.000 - 136.975 MHz)
      const vhfMatches = line.matchAll(/\b(1(?:1[89]|2\d|3[0-6])\.\d{1,3})\s*(MHz)?\b/gi);
      for (const m of vhfMatches) {
        const val = m[1];
        const hasMhz = Boolean(m[2]);
        const hasRadioCue = /\b(?:mhz|vhf|ctaf|fctaf|air[- ]to[- ]air|air[- ]to[- ]ground|company\s+freq|frequency|freq\.?)\b/i.test(line);
        if (!hasMhz && !hasRadioCue) continue;
        const beforeIdx = Math.max(0, (m.index ?? 0) - 24);
        const prefix = line.slice(beforeIdx, m.index ?? 0);
        if (/\b(?:section|clause|part|para|paragraph|table|figure|arn|rev(?:ision)?|version|v)\s*\.?\s*$/i.test(prefix)) continue;
        if (PHONE_OR_ARN_OR_SECTION_CONTEXT.test(line) && !hasMhz) continue;

        const num = Number.parseFloat(val);
        if (!Number.isFinite(num) || num < 118 || num > 136.975) continue;

        const type = inferAviationFrequencyType(line);
        const dedupeKey = `${type}:${val}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        const excerpt = line.slice(0, 260);
        results.push({
          id: `freq-${contentHash(`${documentId}|${page.pageNumber ?? activeHeading}|${type}|${val}|${excerpt}`)}`,
          name: cleanFrequencyName(line, m[0], `${type.toUpperCase()} ${val} MHz`),
          type,
          value: val,
          whenToUse: line.slice(0, 180),
          pageNumber: page.pageNumber,
          sectionLabel,
          sourceExcerpt: excerpt,
        });
      }

      // 2. UHF CB channels (1-80)
      const uhfMatches = line.matchAll(/\bUHF(?:\s*CB)?\s*(?:Ch(?:annel)?\.?\s*)?(\d{1,2})\b/gi);
      for (const m of uhfMatches) {
        const chNum = Number.parseInt(m[1], 10);
        if (chNum < 1 || chNum > 80) continue;
        const val = String(chNum);
        const dedupeKey = `uhf_cb:${val}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        const excerpt = line.slice(0, 260);
        results.push({
          id: `freq-${contentHash(`${documentId}|${page.pageNumber ?? activeHeading}|uhf_cb|${val}|${excerpt}`)}`,
          name: cleanFrequencyName(line, m[0], `UHF CB Ch ${val}`),
          type: 'uhf_cb',
          value: val,
          whenToUse: line.slice(0, 180),
          pageNumber: page.pageNumber,
          sectionLabel,
          sourceExcerpt: excerpt,
        });
      }

      // 3. Named agency radio channels / talkgroups
      const agencyMatch = line.match(/\b((?:GRN|PMR|VHF\s+High|UHF\s+Simplex|Talkgroup|Agency\s+Channel|Fireground\s+Channel)\s+[A-Za-z0-9/-]{1,24})\b/i);
      if (agencyMatch && !PHONE_OR_ARN_OR_SECTION_CONTEXT.test(line)) {
        const val = agencyMatch[1].trim();
        const dedupeKey = `agency_radio:${val.toLowerCase()}`;
        if (!seen.has(dedupeKey)) {
          seen.add(dedupeKey);
          const excerpt = line.slice(0, 260);
          results.push({
            id: `freq-${contentHash(`${documentId}|${page.pageNumber ?? activeHeading}|agency_radio|${val}|${excerpt}`)}`,
            name: cleanFrequencyName(line, agencyMatch[0], val),
            type: 'agency_radio',
            value: val,
            whenToUse: line.slice(0, 180),
            pageNumber: page.pageNumber,
            sectionLabel,
            sourceExcerpt: excerpt,
          });
        }
      }
    }
  }

  return results;
}
