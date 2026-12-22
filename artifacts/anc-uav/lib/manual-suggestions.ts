import type { ExtractedManualPage } from '../data/types';
import type { AgencyFrequencyType } from './agency-frequencies';
import type { OperationType, ProcedureSituation } from './flight-procedures';

export type SuggestedProcedure = {
  id: string;
  situation: ProcedureSituation;
  heading: string;
  /** null when section does not clearly state VLOS, EVLOS, or BVLOS — UI must ask, never assume VLOS. */
  operationType: OperationType | null;
  exactWording: string;
  pageStart: number | null;
  pageEnd: number | null;
  pageRangeLabel: string;
  sourcePageText: string;
  mayBeIncomplete: boolean;
  incompleteReason: string | null;
};

export type SuggestedFrequency = {
  id: string;
  name: string;
  type: AgencyFrequencyType;
  value: string;
  whenToUse: string;
  pageNumber: number | null;
  sourceExcerpt: string;
};

const CONTENTS_DOT_LEADER = /(?:\.{3,}|(?:\.\s){3,})\s*\d{1,4}\s*$/;

function isPageFooterOrHeader(line: string): boolean {
  const t = line.trim();
  if (!t) return false;
  if (/^(?:page\s+\d+(?:\s+of\s+\d+)?|\d+\s+of\s+\d+|-\s*\d+\s*-|\d{1,3})$/i.test(t)) return true;
  if (/^(?:uncontrolled\s+when\s+printed|commercial\s+in\s+confidence|controlled\s+document)/i.test(t)) return true;
  return false;
}

function isHeadingLine(line: string): boolean {
  const t = line.trim();
  if (!t || t.length > 130 || CONTENTS_DOT_LEADER.test(t)) return false;
  if (/^#{1,6}\s+\S/.test(t)) return true;
  if (/^\d+(?:\.\d+){0,4}\.?\s+[A-Z][^\n]{1,100}$/.test(t) && !/[.!?]$/.test(t)) {
    return t.split(/\s+/).length <= 12;
  }
  const letters = t.replace(/[^A-Za-z]/g, '');
  if (letters.length >= 5 && letters.length <= 90 && letters === letters.toUpperCase() && !/[.!?;:]$/.test(t)) {
    return true;
  }
  return false;
}

function detectOperationTypeStrict(section: string, body: string): OperationType | null {
  const sec = section.toUpperCase();
  const hasSecVlos = /\bVLOS\b/.test(sec);
  const hasSecEvlos = /\bEVLOS\b/.test(sec);
  const hasSecBvlos = /\bBVLOS\b/.test(sec);
  const secCount = Number(hasSecVlos) + Number(hasSecEvlos) + Number(hasSecBvlos);
  if (secCount === 1) {
    if (hasSecBvlos) return 'BVLOS';
    if (hasSecEvlos) return 'EVLOS';
    if (hasSecVlos) return 'VLOS';
  }
  if (secCount > 1) return null;

  const txt = body.toUpperCase();
  const hasTxtVlos = /\bVLOS\b/.test(txt);
  const hasTxtEvlos = /\bEVLOS\b/.test(txt);
  const hasTxtBvlos = /\bBVLOS\b/.test(txt);
  const txtCount = Number(hasTxtVlos) + Number(hasTxtEvlos) + Number(hasTxtBvlos);
  if (txtCount === 1) {
    if (hasTxtBvlos) return 'BVLOS';
    if (hasTxtEvlos) return 'EVLOS';
    if (hasTxtVlos) return 'VLOS';
  }
  return null;
}

function classifyProcedureHeading(heading: string, bodyPreview: string): { situation: ProcedureSituation; title: string } | null {
  const h = heading.trim();
  const combined = `${h} ${bodyPreview.slice(0, 300)}`.toLowerCase();

  // Radio scripts first (explicit phraseology / broadcast wording)
  if (/\b(?:traffic\s+avoidance|crewed\s+aircraft|manned\s+aircraft)\b/.test(h.toLowerCase()) && /\b(?:script|broadcast|phraseology|call|transmit)\b/.test(combined)) {
    return { situation: 'traffic_avoidance_script', title: h };
  }
  if (/\b(?:radio\s+(?:script|call|phraseology|broadcast)|ctaf\s+(?:broadcast|call)|standard\s+(?:broadcast|phraseology))\b/.test(h.toLowerCase())) {
    if (/\b(?:traffic\s+avoidance|crewed\s+aircraft|conflict)\b/.test(combined)) {
      return { situation: 'traffic_avoidance_script', title: h };
    }
    return { situation: 'other_radio_script', title: h };
  }

  // Control link / C2 / fly-away strictly separate from comms/radio failures
  if (/\b(?:fly[- ]?away|lost\s+(?:c2|command|control|rc)\s*link|lost\s+link|loss\s+of\s+(?:control|c2|command|rc)\s*(?:link)?|uncontrolled\s+flight)\b/i.test(h)) {
    return { situation: 'fly_away_lost_link', title: h };
  }

  // Loss of communications — preserve exact comms context in heading (crew intercom vs emergency helicopter vs ATC/tower)
  if (/\b(?:loss\s+of\s+comm(?:unication)?s?|lost\s+comm(?:unication)?s?|radio\s+failure|comms?\s+failure|intercom\s+failure|loss\s+of\s+radio|lost\s+(?:radio|contact))\b/i.test(h)) {
    if (/\b(?:c2|command\s+and\s+control|rc\s+link|control\s+link)\b/i.test(h) && !/\b(?:radio|intercom|voice|atc|tower|helicopter)\b/i.test(h)) {
      return { situation: 'fly_away_lost_link', title: h };
    }
    return { situation: 'loss_of_comms', title: h };
  }

  // Crewed aircraft nearby / airspace conflict
  if (/\b(?:crewed\s+aircraft|manned\s+aircraft|conventionally\s+piloted|approaching\s+aircraft|aircraft\s+(?:in\s+the\s+vicinity|nearby|conflict|intrusion)|traffic\s+avoidance)\b/i.test(h)) {
    return { situation: 'crewed_aircraft_nearby', title: h };
  }

  return null;
}

function checkCompleteness(lines: string[]): { mayBeIncomplete: boolean; reason: string | null } {
  const joined = lines.join('\n').trim();
  if (!joined) return { mayBeIncomplete: true, reason: 'Procedure text appears empty.' };

  // Check for trailing incomplete connector or missing terminal punctuation on long body
  if (/\b(?:and|or|then|if|when|until|to|with|following|as follows)\s*[,;:]?$/i.test(joined)) {
    return { mayBeIncomplete: true, reason: 'Check: may be incomplete (text ends mid-clause or before a list).' };
  }

  // Check numbered step continuity (e.g. step 1, 2, 4 -> step 3 missing)
  const stepNums: number[] = [];
  for (const line of lines) {
    const m = line.match(/^(?:step\s+)?(\d{1,2})[.)]\s+/i);
    if (m) stepNums.push(Number.parseInt(m[1], 10));
  }
  if (stepNums.length >= 2) {
    for (let i = 1; i < stepNums.length; i += 1) {
      if (stepNums[i] > stepNums[i - 1] + 1) {
        return {
          mayBeIncomplete: true,
          reason: `Check: may be incomplete (numbered steps jump from ${stepNums[i - 1]} to ${stepNums[i]}).`,
        };
      }
    }
  }
  return { mayBeIncomplete: false, reason: null };
}

/**
 * Extract whole procedures across pages (preserving step order, triggers, conditions, and headings).
 * Returns [] when none are found — never invents wording.
 */
export function extractProcedureSuggestions(
  pages: readonly ExtractedManualPage[],
  _documentTitle = '',
): SuggestedProcedure[] {
  type Block = {
    heading: string;
    sectionContext: string;
    lines: string[];
    pages: number[];
    pageTexts: Map<number, string>;
  };

  const blocks: Block[] = [];
  let current: Block | null = null;
  let activeParentSection = '';

  const flush = () => {
    if (!current || current.lines.length === 0) {
      current = null;
      return;
    }
    blocks.push(current);
    current = null;
  };

  for (const page of pages) {
    const pageNum = page.pageNumber;
    const rawLines = page.text.replace(/\r\n?/g, '\n').split('\n');
    for (const rawLine of rawLines) {
      const line = rawLine.trim();
      if (!line || CONTENTS_DOT_LEADER.test(line) || isPageFooterOrHeader(line)) continue;
      if (isHeadingLine(line)) {
        const cleanHeading = line.replace(/^#{1,6}\s+/, '').trim();
        // Track enclosing VLOS/EVLOS/BVLOS section headings
        if (/\b(?:VLOS|EVLOS|BVLOS)\b/i.test(cleanHeading)) {
          activeParentSection = cleanHeading;
        }
        flush();
        current = {
          heading: cleanHeading,
          sectionContext: `${activeParentSection} ${cleanHeading}`.trim(),
          lines: [],
          pages: pageNum !== null ? [pageNum] : [],
          pageTexts: new Map(pageNum !== null ? [[pageNum, page.text]] : []),
        };
        continue;
      }
      if (current) {
        current.lines.push(line);
        if (pageNum !== null) {
          if (!current.pages.includes(pageNum)) current.pages.push(pageNum);
          if (!current.pageTexts.has(pageNum)) current.pageTexts.set(pageNum, page.text);
        }
      }
    }
  }
  flush();

  const suggestions: SuggestedProcedure[] = [];
  let seq = 0;

  for (const block of blocks) {
    const body = block.lines.join('\n').trim();
    if (body.length < 20) continue;
    const matched = classifyProcedureHeading(block.heading, body);
    if (!matched) continue;

    seq += 1;
    const pageStart = block.pages.length ? Math.min(...block.pages) : null;
    const pageEnd = block.pages.length ? Math.max(...block.pages) : null;
    const pageRangeLabel =
      pageStart === null
        ? 'Text'
        : pageEnd !== null && pageEnd !== pageStart
          ? `${pageStart}–${pageEnd}`
          : String(pageStart);

    const completeness = checkCompleteness(block.lines);
    const sourcePageText = Array.from(block.pageTexts.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([p, txt]) => `--- Page ${p} ---\n${txt.slice(0, 1800)}`)
      .join('\n\n')
      .slice(0, 3600);

    suggestions.push({
      id: `sug-proc-${seq}`,
      situation: matched.situation,
      heading: matched.title,
      operationType: detectOperationTypeStrict(block.sectionContext, body),
      exactWording: body.slice(0, 3800),
      pageStart,
      pageEnd,
      pageRangeLabel,
      sourcePageText: sourcePageText || body.slice(0, 1800),
      mayBeIncomplete: completeness.mayBeIncomplete,
      incompleteReason: completeness.reason,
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
 * Suggest standing agency frequencies from extracted manual pages.
 * Strictly rejects control-link/video frequencies, phone numbers, ARNs, section numbers,
 * and example frequencies inside phraseology tables.
 */
export function extractFrequencySuggestions(
  pages: readonly ExtractedManualPage[],
  _documentTitle = '',
): SuggestedFrequency[] {
  const results: SuggestedFrequency[] = [];
  const seen = new Set<string>();
  let seq = 0;

  for (const page of pages) {
    const lines = page.text.replace(/\r\n?/g, '\n').split('\n');
    let inPhraseologyTable = false;

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i].trim();
      if (!line || CONTENTS_DOT_LEADER.test(line) || isPageFooterOrHeader(line)) continue;

      if (isHeadingLine(line)) {
        inPhraseologyTable = /\b(?:phraseology|sample\s+radio|example\s+(?:radio|broadcast|calls?)|radio\s+scripts?)\b/i.test(line);
        continue;
      }

      if (/\b(?:phraseology\s*\|\s*example|situation\s*\|\s*example\s+call|example\s+broadcast)\b/i.test(line)) {
        inPhraseologyTable = true;
        continue;
      }

      if (inPhraseologyTable) continue;
      if (CONTROL_OR_VIDEO_CONTEXT.test(line)) continue;
      if (PHRASEOLOGY_EXAMPLE_CONTEXT.test(line)) continue;

      // 1. VHF aviation voice frequencies (118.000 - 136.975 MHz) — require explicit MHz or VHF/CTAF/FCTAF/air-to-air/company cue so section numbers (e.g. "126.7") are rejected
      const vhfMatches = line.matchAll(/\b(1(?:1[89]|2\d|3[0-6])\.\d{1,3})\s*(MHz)?\b/gi);
      for (const m of vhfMatches) {
        const val = m[1];
        const hasMhz = Boolean(m[2]);
        const hasRadioCue = /\b(?:mhz|vhf|ctaf|fctaf|air[- ]to[- ]air|air[- ]to[- ]ground|company\s+freq|frequency|freq\.?)\b/i.test(line);
        if (!hasMhz && !hasRadioCue) continue;
        // Reject section/clause/ARN/phone numbers even if nearby words appear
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
        seq += 1;
        results.push({
          id: `sug-freq-${seq}`,
          name: cleanFrequencyName(line, m[0], `${type.toUpperCase()} ${val} MHz`),
          type,
          value: val,
          whenToUse: line.slice(0, 180),
          pageNumber: page.pageNumber,
          sourceExcerpt: line.slice(0, 260),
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
        seq += 1;
        results.push({
          id: `sug-freq-${seq}`,
          name: cleanFrequencyName(line, m[0], `UHF CB Ch ${val}`),
          type: 'uhf_cb',
          value: val,
          whenToUse: line.slice(0, 180),
          pageNumber: page.pageNumber,
          sourceExcerpt: line.slice(0, 260),
        });
      }

      // 3. Named agency radio channels / talkgroups (e.g. "GRN Channel 42", "Talkgroup Ops 1", "PMR Channel 7")
      const agencyMatch = line.match(/\b((?:GRN|PMR|VHF\s+High|UHF\s+Simplex|Talkgroup|Agency\s+Channel|Fireground\s+Channel)\s+[A-Za-z0-9/-]{1,24})\b/i);
      if (agencyMatch && !PHONE_OR_ARN_OR_SECTION_CONTEXT.test(line)) {
        const val = agencyMatch[1].trim();
        const dedupeKey = `agency_radio:${val.toLowerCase()}`;
        if (!seen.has(dedupeKey)) {
          seen.add(dedupeKey);
          seq += 1;
          results.push({
            id: `sug-freq-${seq}`,
            name: cleanFrequencyName(line, agencyMatch[0], val),
            type: 'agency_radio',
            value: val,
            whenToUse: line.slice(0, 180),
            pageNumber: page.pageNumber,
            sourceExcerpt: line.slice(0, 260),
          });
        }
      }
    }
  }

  return results;
}
