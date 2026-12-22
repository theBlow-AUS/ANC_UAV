import type { ManualAnalysisIndex } from '../data/types';
import { cleanDialString, isEmergencyDialString } from './ui-store';
import {
  computeOperationStatus,
  newReocId,
  parseAustralianDate,
  REOC_OPERATIONS,
  type ReocApproval,
  type ReocCondition,
  type ReocContact,
  type ReocDisagreement,
  type ReocIdentity,
  type ReocKeyPerson,
  type ReocOperation,
  type ReocRecord,
  type ReocRequirement,
  type ReocRequirementGroup,
} from './reoc-records';

export type ReocExtractionResult = {
  operatingAgency: string;
  reocHolder: string;
  identity: ReocIdentity;
  keyPeople: ReocKeyPerson[];
  contacts: ReocContact[];
  approvals: ReocApproval[];
  requirements: ReocRequirement[];
  disagreements: ReocDisagreement[];
  statedTotalPages: number | null;
  missingSectionsFromContents: ReocOperation[];
  listedApprovalsInManual: ReocOperation[];
  warnings: string[];
};

const ROLE_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'Chief Executive Officer', regex: /\b(?:chief\s+executive\s+officer|ceo)\b/i },
  { label: 'Chief Remote Pilot', regex: /\b(?:chief\s+remote\s+pilot|crp)\b/i },
  { label: 'Maintenance Controller', regex: /\b(?:maintenance\s+controller|mc)\b/i },
  { label: 'BVLOS Responsible Person', regex: /\bbvlos\s+responsible\s+person\b/i },
  { label: 'EVLOS Responsible Person', regex: /\bevlos\s+responsible\s+person\b/i },
  { label: 'Safety Manager', regex: /\bsafety\s+manager\b/i },
  { label: 'Operations Manager', regex: /\boperations?\s+manager\b/i },
  { label: 'Deputy Chief Remote Pilot', regex: /\bdeputy\s+chief\s+remote\s+pilot\b/i },
];

const PHONE_REGEX = /(?:\+?\d[\d\s()-]{6,18}\d|\b1[38]00[\s-]?\d{3}[\s-]?\d{3}\b|\b13[\s-]?\d{2}[\s-]?\d{2}\b|\b000\b)/g;
const EMAIL_REGEX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const ARN_REGEX = /\b(?:ARN\s*[:#-]?\s*)?(\d{6,8})\b/i;
const INCOMPLETE_ENDING = /\b(?:unless|and|or|because|when|if|to|with|of|from|within|between|at|by|in|for|on|as|until|before|after|that|which|who|must|shall|will|is|are|such\s+as|the\s+following)\s*[,;:]?$/i;

function isAustralianPhoneNumber(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  const national = digits.startsWith('61') ? `0${digits.slice(2)}` : digits;
  return (
    /^04\d{8}$/.test(national) ||
    /^0[2378]\d{8}$/.test(national) ||
    /^1[38]00\d{6}$/.test(national) ||
    /^13\d{4}$/.test(national)
  );
}

function isPlausiblePersonName(value: string): boolean {
  const cleaned = value
    .replace(/\([^)]*\)/g, ' ')
    .replace(/^[\s:|–-]+|[\s:|–-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length > 80 || /[.!?;:]/.test(cleaned)) return false;
  if (/\b(?:note|copy|page|the|table|section|name|position|role|responsible|personnel|person|pilot|officer|manager|chief|remote|unknown|n\/a|yes|no)\b/i.test(cleaned)) {
    return false;
  }
  const tokens = cleaned.split(' ');
  if (tokens.length < 2 || tokens.length > 5) return false;
  const nameToken = /^(?:[\p{Lu}][\p{L}'’-]{1,}|[\p{Lu}]\.)$/u;
  return tokens.every((token) => nameToken.test(token));
}

function isSectionHeading(line: string): boolean {
  return (
    /^[A-Z][A-Z0-9 /&()'’.-]{2,}$/.test(line) ||
    /^\d+(?:\.\d+)*\s+[A-Z][A-Z0-9 /&()'’.-]{2,}$/.test(line)
  );
}

function isCompleteRequirement(text: string): boolean {
  return text.length >= 30 && !INCOMPLETE_ENDING.test(text);
}

function extractRequirements(index: ManualAnalysisIndex): ReocRequirement[] {
  const requirements: ReocRequirement[] = [];
  let section = '';
  let current: { text: string; page: number | null; section: string } | null = null;

  const flush = () => {
    if (!current) return;
    const text = current.text.replace(/\s+/g, ' ').trim();
    const hasRequirementLanguage = /\b(?:must|shall|required|prohibited|only\s+permitted|not\s+operate|maintain|do\s+not|ensure|land|notify|report)\b/i.test(text);
    if (isCompleteRequirement(text) && hasRequirementLanguage && requirements.length < 120) {
      const requirementSection = current.section || 'Unsorted';
      const operation = detectOperationInText(requirementSection) ?? detectOperationInText(text) ?? 'Unsorted';
      const figures = Array.from(
        text.matchAll(/\b\d+(?:[.,]\d+)?\s*(?:m|metres?|ft|feet|km|nm|kt|knots|%)\b/gi),
        (match) => match[0],
      );
      requirements.push({
        id: makeId('req', requirements.length + 1),
        operation,
        condition: detectConditionInText(text),
        group: detectRequirementGroup(text),
        heading: requirementSection,
        exactWording: text.slice(0, 1000),
        figuresWithUnits: Array.from(new Set(figures)).slice(0, 10),
        sourceDocument: index.metadata.manualTitle,
        sourcePage: current.page,
        status: 'Procedures only',
      });
    }
    current = null;
  };

  for (const page of index.pages) {
    for (const rawLine of normalizeTextLines(page.text)) {
      const line = rawLine.trim();
      if (/^(?:table of contents|contents)$/i.test(line) || /(?:\.{3,}|(?:\.\s){3,})\s*\d{1,4}\s*$/.test(line)) {
        continue;
      }
      if (isSectionHeading(line)) {
        flush();
        section = line;
        continue;
      }
      const isNumberedItem = /^(?:\d+(?:\.\d+)*[.)]|[-*•▪])\s+/.test(line);
      const hasRequirementLanguage = /\b(?:must|shall|required|prohibited|only\s+permitted|not\s+operate|maintain|do\s+not|ensure|land|notify|report)\b/i.test(line);
      const startsNewRequirement = isNumberedItem || (hasRequirementLanguage && current && !INCOMPLETE_ENDING.test(current.text));
      if (startsNewRequirement) flush();

      if (!current) {
        if (!hasRequirementLanguage) continue;
        current = { text: line, page: page.pageNumber, section };
        continue;
      }

      // OCR/native PDF extraction can wrap one rule across line or page boundaries.
      // Join only while the preceding text is syntactically unfinished.
      if (INCOMPLETE_ENDING.test(current.text) || /^[a-z]/.test(line) || /^(?:and|or|unless|provided|subject\s+to|except)\b/i.test(line)) {
        current.text = `${current.text} ${line.replace(/^(?:[-*•▪]|\d+(?:\.\d+)*[.)])\s+/, '')}`;
      } else {
        flush();
        if (hasRequirementLanguage) current = { text: line, page: page.pageNumber, section };
      }
    }
  }
  flush();
  return requirements;
}

function extractRevision(text: string): string {
  const match = text.match(/\bRevision(?:\s+(?:Number|No\.?))?\s*[:#.-]?\s*([A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*)/i);
  const candidate = match?.[1]?.trim() ?? '';
  return /^(?:number|no\.?)$/i.test(candidate) ? '' : candidate;
}

function extractScheduleConditions(lines: string[]): string[] {
  const start = lines.findIndex((line) => /^Schedule\s+1\b/i.test(line));
  if (start < 0) return [];
  const conditions: string[] = [];
  let current = '';
  const flush = () => {
    const value = current.replace(/\s+/g, ' ').trim();
    if (value.length >= 16 && conditions.length < 60) conditions.push(value.slice(0, 600));
    current = '';
  };
  for (const line of lines.slice(start + 1)) {
    if (/^(?:Schedule\s+\d+|Definitions|Approved\s+(?:RPA|aircraft)|End\s+of\s+(?:instrument|schedule))\b/i.test(line)) {
      flush();
      break;
    }
    const numbered = line.match(/^(\d{1,2}(?:\.\d+)*[.)])\s+(.+)$/);
    if (numbered) {
      flush();
      current = `${numbered[1]} ${numbered[2]}`;
    } else if (current && !isSectionHeading(line)) {
      current += ` ${line}`;
    } else if (current) {
      flush();
    }
  }
  flush();
  return Array.from(new Set(conditions));
}

function extractApprovedAircraft(lines: string[]): string[] {
  const headingIndex = lines.findIndex(
    (line) =>
      !/^definitions?\b/i.test(line) &&
      /^approved\s+(?:(?:remotely\s+piloted\s+)?(?:rpas?|aircraft))(?:\s+list)?\s*[:—–-]*$/i.test(line),
  );
  if (headingIndex < 0) return [];
  const aircraft: string[] = [];
  for (const line of lines.slice(headingIndex + 1)) {
    if (
      /^(?:Schedule\s+\d+|Definitions|Conditions|Instrument\s+conditions|Holder|Revision)\b/i.test(line) ||
      isSectionHeading(line)
    ) break;
    if (
      /\b(?:DJI|Matrice|Mavic|Phantom|Skydio|Autel|Wingtra|multirotor|fixed-wing|helicopter|group\s+\d)\b/i.test(line) &&
      line.length <= 160
    ) aircraft.push(line);
  }
  return Array.from(new Set(aircraft)).slice(0, 20);
}

function makeId(prefix: string, seq: number) {
  return `${prefix}-${seq}`;
}

function normalizeTextLines(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Joins wrapped personnel-role labels that span adjacent lines into one scannable line. */
function joinWrappedRoleLines(lines: string[]): string[] {
  const joined: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const current = lines[i];
    const next = lines[i + 1];
    if (
      next &&
      /\b(?:bvlos\s+responsible|evlos\s+responsible|chief\s+remote|chief\s+executive|maintenance|deputy\s+chief|operations|safety)$/i.test(
        current,
      ) &&
      /^(?:person|pilot|officer|controller|manager)\b/i.test(next)
    ) {
      joined.push(`${current} ${next}`);
      i += 1;
    } else {
      joined.push(current);
    }
  }
  return joined;
}

function detectOperationInText(text: string): ReocOperation | null {
  if (/\bevlos\s+class\s*1\b/i.test(text)) return 'EVLOS class 1';
  if (/\bevlos\s+class\s*2\b/i.test(text)) return 'EVLOS class 2';
  if (/\bevlos\b/i.test(text)) return 'EVLOS class 1';
  if (/\bbvlos\b/i.test(text)) return 'BVLOS';
  if (/\bnight\s+(?:operations?|flight|rpa|uav)\b/i.test(text)) return 'night';
  if (/\bvlos\b/i.test(text)) return 'VLOS';
  return null;
}

function detectConditionInText(text: string): ReocCondition {
  if (/\b(?:octa|outside\s+controlled\s+airspace)\b/i.test(text)) return 'OCTA';
  if (/\bcontrolled\s+airspace\b/i.test(text)) return 'controlled airspace';
  if (/\b(?:near\s+(?:an?\s+)?aerodrome|within\s+3\s*nm|controlled\s+aerodrome)\b/i.test(text)) {
    return 'near an aerodrome';
  }
  if (/\b(?:above\s+400\s*ft|exceed(?:ing)?\s+400\s*ft|above\s+120\s*m)\b/i.test(text)) {
    return 'above 400 ft AGL';
  }
  if (/\b(?:within\s+30\s*m\s+of\s+people|closer\s+than\s+30\s*m)\b/i.test(text)) {
    return 'within 30 m of people';
  }
  if (/\b(?:rain|precipitation|wet\s+weather)\b/i.test(text)) return 'rain';
  if (/\b(?:emergency\s+services?|firefighting|emergency\s+helicopter)\b/i.test(text)) {
    return 'emergency services';
  }
  return 'none';
}

function detectRequirementGroup(text: string): ReocRequirementGroup {
  if (/\b(?:approval|instrument|exemption|permission|casa\.evlos|casa\.reoc)\b/i.test(text)) {
    return 'approval needed';
  }
  if (/\b(?:observer|spotter|crew|team)\b/i.test(text)) return 'crew and observers';
  if (/\b(?:repl|pilot|licence|proficiency|currency|training)\b/i.test(text)) return 'pilot';
  if (/\b(?:aircraft|rpa|battery|fail-?safe|transponder|strobe|equipment)\b/i.test(text)) {
    return 'aircraft and equipment';
  }
  if (/\b(?:height|altitude|400\s*ft|120\s*m|30\s*m|distance|separation|1500\s*m)\b/i.test(text)) {
    return 'distance and height';
  }
  if (/\b(?:weather|visibility|cloud|wind|rain|vmc)\b/i.test(text)) return 'weather';
  if (/\b(?:airspace|radio|vhf|ctaf|broadcast|notam|aerodrome|runway)\b/i.test(text)) {
    return 'airspace and radio';
  }
  if (/\b(?:pre-?flight|before\s+flight|briefing|jsa|risk\s+assessment|check)\b/i.test(text)) {
    return 'before flight';
  }
  if (/\b(?:lost\s+link|emergency|incident|accident|abort|land\s+immediately)\b/i.test(text)) {
    return 'if something goes wrong';
  }
  return 'Unsorted';
}

/** Dedicated CASA instrument and ReOC certificate reader. */
export function extractCasaInstrument(index: ManualAnalysisIndex): ReocApproval[] {
  const fullText = index.pages.map((p) => p.text).join('\n\n');
  const lines = normalizeTextLines(fullText);
  const headerSlice = fullText.slice(0, 1500);

  const specificInstrumentMatch =
    fullText.match(/\bInstrument\s+number\s*[:.-]?\s*(CASA\.[A-Z0-9.-]+)\b/i) ??
    fullText.match(/\b(CASA\.(?:EVLOS|BVLOS|RPA|NIGHT)\.[A-Z0-9.-]+)\b/i);

  const reocCertMatch =
    !specificInstrumentMatch &&
    /\b(?:Civil\s+Aviation\s+Safety\s+Authority|commences\s+on|is\s+repealed\s+at\s+the\s+end\s+of|Schedule\s+1)\b/i.test(
      headerSlice,
    )
      ? headerSlice.match(/\b(?:Number\s*[:.-]?\s*)?(CASA\.ReOC\.[A-Z0-9.-]+)\b/i)
      : null;

  const instrumentMatch = specificInstrumentMatch ?? reocCertMatch;
  if (!instrumentMatch) return [];

  const instrumentNumber = instrumentMatch[1].trim();
  const isReocCertificate = /^CASA\.ReOC\./i.test(instrumentNumber);
  const revision = extractRevision(fullText);
  const revMatch = revision || '';
  const holderMatch =
    fullText.match(/\b(?:Holder|Issued\s+to|Name\s+of\s+holder|Operator)\s*[:.-]?\s*([^\n]{3,120})/i);
  const arnMatch = fullText.match(/\bARN\s*[:#-]?\s*(\d{6,8})\b/i);
  const startMatch = fullText.match(
    /\b(?:commences\s+on|effective\s+from|start\s+date)\s*[:.-]?\s*(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{4})\b/i,
  );
  const expiryMatch = fullText.match(
    /\b(?:is\s+repealed\s+at\s+the\s+end\s+of|will\s+expire\s+on|expires?\s+on|expiry(?:\s+date)?)\s*[:.-]?\s*(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{4})\b/i,
  );
  const areaMatch = fullText.match(/\b(?:Area\s+of\s+operation|Location)\s*[:.-]?\s*([^\n]{3,120})/i);

  let allows: ReocOperation = 'VLOS';
  if (!isReocCertificate) {
    if (/CASA\.EVLOS\./i.test(instrumentNumber) || /\b(?:approval|authoris(?:ation|ed)|instrument)\b[^\n]{0,80}\bEVLOS\b/i.test(headerSlice)) {
      allows = /\bclass\s*2\b/i.test(headerSlice) ? 'EVLOS class 2' : 'EVLOS class 1';
    } else if (/CASA\.BVLOS\./i.test(instrumentNumber) || /\b(?:approval|authoris(?:ation|ed)|instrument)\b[^\n]{0,80}\bBVLOS\b/i.test(headerSlice)) {
      allows = 'BVLOS';
    } else if (/CASA\.NIGHT\./i.test(instrumentNumber) || /\b(?:approval|authoris(?:ation|ed)|instrument)\b[^\n]{0,80}\bnight\s+operations?\b/i.test(headerSlice)) {
      allows = 'night';
    }
  }

  const approvedAircraft = extractApprovedAircraft(lines);
  const conditions = extractScheduleConditions(lines);
  const instrumentPage =
    index.pages.find((page) => page.text.toLowerCase().includes(instrumentNumber.toLowerCase()))?.pageNumber ??
    index.pages[0]?.pageNumber ??
    1;
  const approvalIdSource = `${instrumentNumber}-${revision || index.metadata.manualVersion || index.documentId}`;
  return [
    {
      id: `approval-${approvalIdSource.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      instrumentNumber,
      revision: revMatch,
      holder: holderMatch ? holderMatch[1].trim() : index.metadata.operatorName,
      arn: arnMatch ? arnMatch[1].trim() : '',
      allows,
      area: areaMatch ? areaMatch[1].trim() : `${index.metadata.country} · ${index.metadata.region}`,
      startDate: startMatch ? startMatch[1].trim() : '',
      expiryDate: expiryMatch ? expiryMatch[1].trim() : '',
      conditions: Array.from(new Set(conditions)).slice(0, 40),
      approvedAircraft,
      confirmedByUser: false,
      superseded: false,
      sourceDocument: index.metadata.manualTitle,
      sourcePage: instrumentPage,
      exactWording: fullText.slice(0, 1200),
    },
  ];
}

export function extractReocFromManual(index: ManualAnalysisIndex): ReocExtractionResult {
  const identity: ReocIdentity = {
    legalName: '',
    tradingName: '',
    arn: '',
    abnOrAcn: '',
    reocNumber: '',
    reocRevision: '',
    effectiveDate: index.metadata.effectiveDateNote || '',
    expiryDate: '',
    address: '',
    phone: '',
    email: '',
    sourceDocument: index.metadata.manualTitle,
    sourcePage: index.pages[0]?.pageNumber ?? null,
  };

  let operatingAgency = '';
  let reocHolder = '';
  const keyPeople: ReocKeyPerson[] = [];
  const contacts: ReocContact[] = [];
  const requirements: ReocRequirement[] = [];
  const disagreements: ReocDisagreement[] = [];
  const warnings: string[] = [];
  const tradingNamesFound: Array<{ value: string; page: number | null }> = [];
  const missingSectionsFromContents: ReocOperation[] = [];
  const listedApprovalsInManual: ReocOperation[] = [];
  let statedTotalPages: number | null = null;
  let seq = 0;

  const docDate = index.metadata.effectiveDateNote || '';

  for (const page of index.pages) {
    const rawLines = normalizeTextLines(page.text);
    const lines = joinWrappedRoleLines(rawLines);
    let inPersonnelSection = false;

    // Check stated total pages ("Page X of 443")
    const ofPages = page.text.match(/\bof\s+(\d{2,4})\b/i);
    if (ofPages) {
      const total = Number.parseInt(ofPages[1], 10);
      if (total > index.pages.length && (statedTotalPages === null || total > statedTotalPages)) {
        statedTotalPages = total;
      }
    }

    // Check for operating agency vs ReOC holder / managed service provider
    const mspMatch = page.text.match(
      /\b(?:managed\s+service\s+provider|reoc\s+holder)\s*[:.-]?\s*([A-Z][A-Za-z0-9 &.,'-]{2,80})/,
    );
    if (mspMatch && !reocHolder) reocHolder = mspMatch[1].trim();
    const agencyMatch = page.text.match(
      /\b(?:operating\s+agency|agency)\s*[:.-]?\s*([A-Z][A-Za-z0-9 &.,'-]{2,80})/,
    );
    if (agencyMatch && !operatingAgency) operatingAgency = agencyMatch[1].trim();

    // Check precedence wording
    const precedenceMatch = page.text.match(
      /[^.\n]*(?:schedule\s+1\s+conditions?\s+override|reoc\s+manual\s+overrides?\s+the\s+sop|takes?\s+precedence\s+over)[^.\n]*\.?/i,
    );
    if (precedenceMatch) {
      seq += 1;
      disagreements.push({
        id: makeId('prec', seq),
        topic: 'Document precedence stated',
        firstStatement: precedenceMatch[0].trim(),
        firstSource: `${index.metadata.manualTitle} (p. ${page.pageNumber ?? '?'})`,
        secondStatement: 'Verify which document governs the current operation.',
        secondSource: index.metadata.manualTitle,
        precedenceWording: precedenceMatch[0].trim(),
      });
    }

    for (const line of lines) {
      if (/^(?:key\s+)?personnel(?:\s+details)?$/i.test(line)) {
        inPersonnelSection = true;
      } else if (isSectionHeading(line)) {
        inPersonnelSection = false;
      }

      // Contents page check for missing BVLOS/EVLOS sections
      if (/(?:\.{3,}|(?:\.\s){3,})\s*(\d{1,4})\s*$/.test(line)) {
        const pageNum = Number.parseInt(line.match(/(\d{1,4})\s*$/)?.[1] ?? '0', 10);
        const op = detectOperationInText(line);
        if (op && pageNum > index.pages.length && !missingSectionsFromContents.includes(op)) {
          missingSectionsFromContents.push(op);
        }
        continue;
      }

      // Organisation details table matching
      const legalMatch = line.match(/\b(?:name\s+of\s+legal\s+entity|legal\s+name)\s*[:|\t-]\s*(.+)$/i);
      if (legalMatch && !identity.legalName) {
        identity.legalName = legalMatch[1].trim().slice(0, 200);
        identity.sourcePage = page.pageNumber;
      }
      const tradingMatch = line.match(/\btrading\s+name\s*[:|\t-]\s*(.+)$/i);
      if (tradingMatch) {
        const val = tradingMatch[1].trim().slice(0, 200);
        if (!identity.tradingName) identity.tradingName = val;
        if (!tradingNamesFound.some((t) => t.value.toLowerCase() === val.toLowerCase())) {
          tradingNamesFound.push({ value: val, page: page.pageNumber });
        }
      }
      const arnField = line.match(/\b(?:aviation\s+reference\s+number|arn)\s*[:|\t#-]\s*(\d{6,8})\b/i);
      if (arnField && !identity.arn) identity.arn = arnField[1].trim();
      const abnField = line.match(/\b(?:abn|acn)\s*[:|\t#-]\s*([\d\s]{9,18})\b/i);
      if (abnField && !identity.abnOrAcn) identity.abnOrAcn = abnField[1].trim();
      const reocField = line.match(/\b(CASA\.ReOC\.[A-Z0-9.-]+)\b/i);
      if (reocField && !identity.reocNumber) identity.reocNumber = reocField[1].trim();
      const expiryField = line.match(
        /\b(?:expiry(?:\s+date)?|will\s+expire\s+on)\s*[:|\t-]\s*(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{4})\b/i,
      );
      if (expiryField && !identity.expiryDate) identity.expiryDate = expiryField[1].trim();
      const addrField = line.match(/\b(?:registered\s+office\s+address|operational\s+headquarters\s+address|address)\s*[:|\t-]\s*(.+)$/i);
      if (addrField && !identity.address) identity.address = addrField[1].trim().slice(0, 400);
      const emailField = line.match(EMAIL_REGEX);
      if (emailField && !identity.email && /\b(?:organisation|office|headquarters|contact|email)\b/i.test(line)) {
        identity.email = emailField[0].trim();
      }

      // Listed approvals in manual table (e.g. EVLOS, BVLOS, Night)
      if (/\b(?:approval|approved|authoris|exemption|ex\d+\/\d+)\b/i.test(line)) {
        const op = detectOperationInText(line);
        if (op && !listedApprovalsInManual.includes(op)) {
          listedApprovalsInManual.push(op);
        }
      }

      // Key personnel rows (including wrapped labels joined above)
      for (const role of ROLE_PATTERNS) {
        if (!role.regex.test(line)) continue;
        const afterRole = line.replace(role.regex, '').replace(/^[\s:|–-]+/, '').trim();
        const personArn = afterRole.match(ARN_REGEX)?.[1] ?? '';
        const personEmail = afterRole.match(EMAIL_REGEX)?.[0] ?? '';
        const phones = Array.from(afterRole.matchAll(PHONE_REGEX), (m) => m[0].trim()).filter(
          (p) => !isEmergencyDialString(p) && isAustralianPhoneNumber(p),
        );
        const dateApproved =
          afterRole.match(/\b(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}|\d{1,2}[/-]\d{1,2}[/-]\d{4})\b/)?.[1] ?? '';
        const namePart = afterRole
          .split(/\s{2,}|\t|\||ARN\b|Email\b|Phone\b|Mobile\b|Date\b|Approved\b/i)[0]
          ?.replace(/\b\d{6,8}\b/, '')
          .trim() ?? '';
        const hasPersonEvidence = Boolean(personArn || personEmail || phones.length || dateApproved);
        if (isPlausiblePersonName(namePart) && (inPersonnelSection || hasPersonEvidence)) {
          seq += 1;
          keyPeople.push({
            id: makeId('person', seq),
            position: role.label,
            name: namePart,
            arn: personArn,
            dateApproved,
            phone: phones[0] ?? '',
            email: personEmail,
            sourceDocument: index.metadata.manualTitle,
            sourcePage: page.pageNumber,
            documentDate: docDate,
            possiblyOutOfDate: false,
            exactWording: line.slice(0, 600),
          });
        }
        break;
      }

      // Contact extraction (tables or role + phone, plus named roles with no number!)
      // Skip metadata lines (ABN/ACN/ARN/dates) so those numbers are never treated as phone contacts.
      const isMetadataIdLine = /\b(?:abn|acn|arn|aviation\s+reference\s+number|expiry|effective\s+date)\b/i.test(line);
      const rawPhones = isMetadataIdLine
        ? []
        : Array.from(line.matchAll(PHONE_REGEX), (m) => m[0].trim()).filter(
            (token) =>
              !/^\d{4}-\d{2}-\d{2}$/.test(token) &&
              !/^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(token) &&
              isAustralianPhoneNumber(token),
          );
      const nonEmergencyPhones = rawPhones.filter((p) => {
        if (isEmergencyDialString(p)) {
          warnings.push('Emergency number 000 appeared in a contact table and was excluded. Use the device dialler for emergency calls.');
          return false;
        }
        return cleanDialString(p) !== null;
      });

      const isAtsb = /\bATSB\b|1800\s*011\s*034/i.test(line);
      const hasContactContext =
        /\b(?:contact|notify|call|phone|telephone|mobile|reporting|duty\s+officer|operations?\s+(?:centre|desk)|air\s+desk|chief\s+remote\s+pilot|hotline)\b/i.test(line);
      if (nonEmergencyPhones.length > 0 && line.length <= 220 && hasContactContext) {
        const roleLabel = line
          .split(nonEmergencyPhones[0])[0]
          .replace(/[:|\t–-]+$/, '')
          .trim();
        if (roleLabel && /[A-Za-z]{2,}/.test(roleLabel)) {
          seq += 1;
          contacts.push({
            id: makeId('contact', seq),
            nameOrRole: roleLabel.slice(0, 120),
            number: nonEmergencyPhones[0],
            whenToUse: isAtsb ? 'Aviation incident / accident reporting (not an emergency dialler)' : '',
            hours: /\b24\s*\/\s*7\b|24\s+hours/i.test(line) ? '24/7' : '',
            isReportingContact: isAtsb,
            sourceDocument: index.metadata.manualTitle,
            sourcePage: page.pageNumber,
            documentDate: docDate,
            possiblyOutOfDate: false,
            exactWording: line.slice(0, 600),
          });
        }
      } else if (
        /\b(?:duty\s+officer|state\s+operations\s+centre|operations\s+centre|air\s+desk|aviation\s+desk|chief\s+remote\s+pilot)\b/i.test(
          line,
        ) &&
        /\b(?:contact|notify|call|phone|report\s+to)\b/i.test(line) &&
        rawPhones.length === 0
      ) {
        const roleMatch = line.match(
          /\b((?:[A-Z]{2,8}\s+)?(?:Duty\s+Officer|State\s+Operations\s+Centre|Operations\s+Centre|Air\s+Desk|Chief\s+Remote\s+Pilot))\b/i,
        );
        if (roleMatch && !contacts.some((c) => c.nameOrRole.toLowerCase() === roleMatch[1].toLowerCase())) {
          seq += 1;
          contacts.push({
            id: makeId('contact', seq),
            nameOrRole: roleMatch[1].trim(),
            number: 'Number not found',
            whenToUse: 'Referenced in manual without a phone number',
            hours: '',
            isReportingContact: false,
            sourceDocument: index.metadata.manualTitle,
            sourcePage: page.pageNumber,
            documentDate: docDate,
            possiblyOutOfDate: false,
            exactWording: line.slice(0, 600),
          });
        }
      }

    }
  }

  requirements.push(...extractRequirements(index));
  // Trading name disagreement across pages
  if (tradingNamesFound.length > 1) {
    seq += 1;
    disagreements.push({
      id: makeId('trading', seq),
      topic: 'Trading name differs across pages',
      firstStatement: tradingNamesFound[0].value,
      firstSource: `${index.metadata.manualTitle} (p. ${tradingNamesFound[0].page ?? '?'})`,
      secondStatement: tradingNamesFound[1].value,
      secondSource: `${index.metadata.manualTitle} (p. ${tradingNamesFound[1].page ?? '?'})`,
    });
  }

  const approvals = extractCasaInstrument(index);
  if (statedTotalPages !== null) {
    warnings.push(
      `Document pages reference ${statedTotalPages} total pages, but ${index.pages.length} page${index.pages.length === 1 ? '' : 's'} were supplied.`,
    );
  }

  return {
    operatingAgency: operatingAgency || index.metadata.operatorName,
    reocHolder: reocHolder || identity.legalName || index.metadata.reocLabel || index.metadata.operatorName,
    identity,
    keyPeople,
    contacts,
    approvals,
    requirements,
    disagreements,
    statedTotalPages,
    missingSectionsFromContents,
    listedApprovalsInManual,
    warnings: Array.from(new Set(warnings)),
  };
}

/** Marks an older role holder as possiblyOutOfDate when a newer document names a different person in the same role. */
export function mergeKeyPeopleHistory(
  existing: ReocKeyPerson[],
  incoming: ReocKeyPerson[],
): ReocKeyPerson[] {
  const combined = [...existing.map((p) => ({ ...p })), ...incoming.map((p) => ({ ...p }))];
  for (let i = 0; i < combined.length; i += 1) {
    for (let j = i + 1; j < combined.length; j += 1) {
      const a = combined[i];
      const b = combined[j];
      if (a.position.toLowerCase() !== b.position.toLowerCase()) continue;
      if (a.name.toLowerCase() === b.name.toLowerCase()) continue;
      const dateA = parseAustralianDate(a.documentDate);
      const dateB = parseAustralianDate(b.documentDate);
      if (dateA && dateB) {
        if (dateA.getTime() < dateB.getTime()) a.possiblyOutOfDate = true;
        else if (dateB.getTime() < dateA.getTime()) b.possiblyOutOfDate = true;
      } else {
        a.possiblyOutOfDate = true;
      }
    }
  }
  return combined;
}

export function compareInstrumentRevisions(left: string, right: string): number | null {
  const normalize = (value: string) =>
    value.trim().replace(/^(?:revision|rev|version)\s*/i, '').replace(/\s+/g, '');
  const a = normalize(left);
  const b = normalize(right);
  if (!a || !b) return null;
  if (a.toLowerCase() === b.toLowerCase()) return 0;

  const parts = (value: string) => {
    if (!/^\d+(?:[.-]\d+)*$/.test(value)) return null;
    return value.split(/[.-]/).map((item) => Number.parseInt(item, 10));
  };
  const aParts = parts(a);
  const bParts = parts(b);
  if (aParts && bParts) {
    const length = Math.max(aParts.length, bParts.length);
    for (let index = 0; index < length; index += 1) {
      const delta = (aParts[index] ?? 0) - (bParts[index] ?? 0);
      if (delta !== 0) return Math.sign(delta);
    }
    return 0;
  }

  if (/^[A-Z]$/i.test(a) && /^[A-Z]$/i.test(b)) {
    return Math.sign(a.toUpperCase().charCodeAt(0) - b.toUpperCase().charCodeAt(0));
  }
  return null;
}

function compareApprovalVersion(left: ReocApproval, right: ReocApproval): number | null {
  const revisionOrder = compareInstrumentRevisions(left.revision, right.revision);
  if (revisionOrder !== null) return revisionOrder;
  const leftDate = parseAustralianDate(left.startDate);
  const rightDate = parseAustralianDate(right.startDate);
  if (!leftDate || !rightDate || leftDate.getTime() === rightDate.getTime()) return null;
  return leftDate.getTime() > rightDate.getTime() ? 1 : -1;
}

function approvalMergeKey(approval: ReocApproval): string {
  const instrument = approval.instrumentNumber.trim().toLowerCase();
  const revision = approval.revision.trim().toLowerCase();
  if (revision) return `${instrument}|rev:${revision}`;
  return `${instrument}|unknown:${approval.sourceDocument.trim().toLowerCase()}|${approval.startDate}|${approval.expiryDate}`;
}

/** Merges a newly extracted ReOC record into an existing record for the same operator without shadowing earlier documents. */
export function mergeReocRecords(
  existing: ReocRecord,
  incoming: ReocRecord,
  now = new Date(),
): ReocRecord {
  const identityRevisionOrder = compareInstrumentRevisions(
    incoming.identity.reocRevision,
    existing.identity.reocRevision,
  );
  const incomingIdentityIsOlder = identityRevisionOrder !== null && identityRevisionOrder < 0;
  const mergedIdentity: ReocIdentity = {
    legalName: incoming.identity.legalName || existing.identity.legalName,
    tradingName: incoming.identity.tradingName || existing.identity.tradingName,
    arn: incoming.identity.arn || existing.identity.arn,
    abnOrAcn: incoming.identity.abnOrAcn || existing.identity.abnOrAcn,
    reocNumber: incoming.identity.reocNumber || existing.identity.reocNumber,
    reocRevision: incomingIdentityIsOlder
      ? existing.identity.reocRevision
      : incoming.identity.reocRevision || existing.identity.reocRevision,
    effectiveDate: incomingIdentityIsOlder
      ? existing.identity.effectiveDate
      : incoming.identity.effectiveDate || existing.identity.effectiveDate,
    expiryDate: incoming.identity.expiryDate || existing.identity.expiryDate,
    address: incoming.identity.address || existing.identity.address,
    phone: incoming.identity.phone || existing.identity.phone,
    email: incoming.identity.email || existing.identity.email,
    sourceDocument: incoming.identity.legalName ? incoming.identity.sourceDocument : existing.identity.sourceDocument,
    sourcePage: incoming.identity.legalName ? incoming.identity.sourcePage : existing.identity.sourcePage,
  };

  // Deduplicate identical key people (same role + name + doc) before flagging superseded roles
  const existingKeys = new Set(
    existing.keyPeople.map((p) => `${p.position.toLowerCase()}|${p.name.toLowerCase()}|${p.sourceDocument.toLowerCase()}`),
  );
  const newPeople = incoming.keyPeople.filter(
    (p) => !existingKeys.has(`${p.position.toLowerCase()}|${p.name.toLowerCase()}|${p.sourceDocument.toLowerCase()}`),
  );
  const keyPeople = mergeKeyPeopleHistory(existing.keyPeople, newPeople).slice(0, 60);

  // Merge contacts without duplicating identical role + number entries
  const contactMap = new Map<string, ReocContact>();
  for (const c of [...existing.contacts, ...incoming.contacts]) {
    const key = `${c.nameOrRole.toLowerCase()}|${c.number.toLowerCase()}`;
    if (!contactMap.has(key)) contactMap.set(key, { ...c });
  }
  const contacts = Array.from(contactMap.values()).slice(0, 80);

  // Keep separate instrument revisions. Confirmation transfers only to an exact revision match.
  const approvalMap = new Map<string, ReocApproval>();
  for (const a of existing.approvals) {
    approvalMap.set(approvalMergeKey(a), { ...a });
  }
  for (const a of incoming.approvals) {
    const key = approvalMergeKey(a);
    const prev = approvalMap.get(key);
    approvalMap.set(
      key,
      prev
        ? {
            ...a,
            confirmedByUser: prev.confirmedByUser || a.confirmedByUser,
            superseded: prev.superseded ?? a.superseded,
          }
        : { ...a, confirmedByUser: false, superseded: false },
    );
  }
  const approvals = Array.from(approvalMap.values());
  for (const approval of approvals) {
    approval.superseded = false;
  }
  for (let leftIndex = 0; leftIndex < approvals.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < approvals.length; rightIndex += 1) {
      const left = approvals[leftIndex];
      const right = approvals[rightIndex];
      if (left.instrumentNumber.trim().toLowerCase() !== right.instrumentNumber.trim().toLowerCase()) continue;
      const order = compareApprovalVersion(left, right);
      if (order === null || order === 0) continue;
      if (order < 0) left.superseded = true;
      else right.superseded = true;
    }
  }
  approvals.splice(40);

  // Merge requirements, documents, and disagreements
  const reqSet = new Set(existing.requirements.map((r) => `${r.operation}|${r.exactWording}`));
  const requirements = [
    ...existing.requirements,
    ...incoming.requirements.filter((r) => !reqSet.has(`${r.operation}|${r.exactWording}`)),
  ].slice(0, 200);

  const docMap = new Map(existing.documents.map((d) => [d.documentId, d]));
  for (const d of incoming.documents) docMap.set(d.documentId, d);
  const documents = Array.from(docMap.values()).slice(0, 40);

  const disSet = new Set(existing.disagreements.map((d) => `${d.topic}|${d.firstStatement}|${d.secondStatement}`));
  const disagreements = [
    ...existing.disagreements,
    ...incoming.disagreements.filter((d) => !disSet.has(`${d.topic}|${d.firstStatement}|${d.secondStatement}`)),
  ].slice(0, 40);

  const statuses = {} as ReocRecord['operationStatuses'];
  for (const op of REOC_OPERATIONS) {
    statuses[op] = computeOperationStatus({
      operation: op,
      approvals,
      listedInManual:
        existing.operationStatuses[op] === 'Listed only' || incoming.operationStatuses[op] === 'Listed only',
      hasProcedures: requirements.some((r) => r.operation === op),
      missingInContents:
        existing.operationStatuses[op] === 'Not supplied' && incoming.operationStatuses[op] === 'Not supplied',
      now,
    });
  }

  return {
    id: existing.id,
    linkedReocLabel: existing.linkedReocLabel || incoming.linkedReocLabel,
    operatingAgency: incoming.operatingAgency || existing.operatingAgency,
    reocHolder: incoming.reocHolder || existing.reocHolder,
    identity: mergedIdentity,
    keyPeople,
    contacts,
    approvals,
    requirements,
    operationStatuses: statuses,
    documents,
    disagreements,
    updatedAt: now.toISOString(),
  };
}

export type ReocReviewDecision = 'include' | 'skip';

export type ReocReviewDecisions = {
  identity?: ReocReviewDecision;
  keyPeople: Record<string, ReocReviewDecision>;
  contacts: Record<string, ReocReviewDecision>;
  approvals: Record<string, ReocReviewDecision>;
  requirements: Record<string, ReocReviewDecision>;
  disagreements: Record<string, ReocReviewDecision>;
  listedApprovals: Partial<Record<ReocOperation, ReocReviewDecision>>;
};

function hasIdentitySuggestions(extraction: ReocExtractionResult): boolean {
  return Boolean(
    extraction.operatingAgency ||
      extraction.reocHolder ||
      Object.entries(extraction.identity).some(
        ([key, value]) => key !== 'sourceDocument' && key !== 'sourcePage' && typeof value === 'string' && value.trim(),
      ),
  );
}

export function getUnreviewedReocItems(
  extraction: ReocExtractionResult,
  decisions: ReocReviewDecisions,
): string[] {
  const unreviewed: string[] = [];
  if (hasIdentitySuggestions(extraction) && !decisions.identity) unreviewed.push('organisation identity');
  const groups: Array<[string, Array<{ id: string }>, Record<string, ReocReviewDecision>]> = [
    ['key people', extraction.keyPeople, decisions.keyPeople],
    ['contacts', extraction.contacts, decisions.contacts],
    ['CASA instruments', extraction.approvals, decisions.approvals],
    ['requirements', extraction.requirements, decisions.requirements],
    ['document disagreements', extraction.disagreements, decisions.disagreements],
  ];
  for (const [label, items, groupDecisions] of groups) {
    if (items.some((item) => groupDecisions[item.id] !== 'include' && groupDecisions[item.id] !== 'skip')) {
      unreviewed.push(label);
    }
  }
  for (const operation of extraction.listedApprovalsInManual) {
    if (decisions.listedApprovals[operation] !== 'include' && decisions.listedApprovals[operation] !== 'skip') {
      unreviewed.push('listed operations');
      break;
    }
  }
  return unreviewed;
}

function blankIdentity(sourceDocument: string, sourcePage: number | null): ReocIdentity {
  return {
    legalName: '',
    tradingName: '',
    arn: '',
    abnOrAcn: '',
    reocNumber: '',
    reocRevision: '',
    effectiveDate: '',
    expiryDate: '',
    address: '',
    phone: '',
    email: '',
    sourceDocument,
    sourcePage,
  };
}

export function buildReocRecordFromExtraction(input: {
  linkedReocLabel: string;
  index: ManualAnalysisIndex;
  extraction: ReocExtractionResult;
  decisions: ReocReviewDecisions;
  now?: Date;
}): ReocRecord {
  const unreviewed = getUnreviewedReocItems(input.extraction, input.decisions);
  if (unreviewed.length) {
    throw new Error(`Review or skip every extracted ${unreviewed.join(', ')} item before saving.`);
  }
  const now = input.now ?? new Date();
  const extraction = input.extraction;
  const acceptedIdentity = input.decisions.identity === 'include';
  const reviewedApprovals = extraction.approvals.filter((item) => input.decisions.approvals[item.id] === 'include');
  const reviewedRequirements = extraction.requirements.filter((item) => input.decisions.requirements[item.id] === 'include');
  const reviewedListedApprovals = extraction.listedApprovalsInManual.filter(
    (operation) => input.decisions.listedApprovals[operation] === 'include',
  );
  const statuses = {} as ReocRecord['operationStatuses'];
  for (const op of REOC_OPERATIONS) {
    statuses[op] = computeOperationStatus({
      operation: op,
      approvals: reviewedApprovals,
      listedInManual: reviewedListedApprovals.includes(op),
      hasProcedures: reviewedRequirements.some((r) => r.operation === op),
      missingInContents: false,
      now,
    });
  }

  return {
    id: newReocId(),
    linkedReocLabel: input.linkedReocLabel.trim(),
    operatingAgency: acceptedIdentity ? extraction.operatingAgency : '',
    reocHolder: acceptedIdentity ? extraction.reocHolder : '',
    identity: acceptedIdentity
      ? extraction.identity
      : blankIdentity(input.index.metadata.manualTitle, input.index.pages[0]?.pageNumber ?? null),
    keyPeople: extraction.keyPeople.filter((item) => input.decisions.keyPeople[item.id] === 'include'),
    contacts: extraction.contacts.filter((item) => input.decisions.contacts[item.id] === 'include'),
    approvals: reviewedApprovals,
    requirements: reviewedRequirements,
    operationStatuses: statuses,
    documents: [
      {
        documentId: input.index.documentId,
        title: input.index.metadata.manualTitle,
        version: input.index.metadata.manualVersion,
        date: input.index.metadata.effectiveDateNote,
        suppliedPages: input.index.pages.length,
        statedTotalPages: input.extraction.statedTotalPages,
      },
    ],
    disagreements: extraction.disagreements.filter((item) => input.decisions.disagreements[item.id] === 'include'),
    updatedAt: now.toISOString(),
  };
}
