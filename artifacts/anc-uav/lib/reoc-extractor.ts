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

/** Joins wrapped CASA table labels like "BVLOS Responsible\nPerson Joshua Orr" into a single scannable line. */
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
  return 'records';
}

/** Dedicated CASA instrument and ReOC certificate reader. */
export function extractCasaInstrument(index: ManualAnalysisIndex): ReocApproval[] {
  const fullText = index.pages.map((p) => p.text).join('\n\n');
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
  const revMatch = fullText.match(/\bRevision\s*[:.-]?\s*([A-Za-z0-9.]+)\b/i);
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

  // Extract approved RPA / aircraft definitions
  const approvedAircraft: string[] = [];
  const rpaSection = fullText.match(/(?:approved\s+RPA|approved\s+aircraft|Definitions?)[\s\S]{0,1200}/i)?.[0] ?? '';
  for (const line of normalizeTextLines(rpaSection)) {
    if (
      /\b(?:DJI|Matrice|Mavic|Phantom|Skydio|Autel|Wingtra|multirotor|fixed-wing|helicopter|group\s+\d)\b/i.test(line) &&
      line.length <= 160
    ) {
      approvedAircraft.push(line);
    }
  }

  // Extract numbered Schedule 1 conditions
  const conditions: string[] = [];
  const schedMatch = fullText.match(/Schedule\s+1[\s\S]{0,4000}/i);
  const schedText = schedMatch ? schedMatch[0] : fullText;
  for (const line of normalizeTextLines(schedText)) {
    if (/^\d{1,2}[.)]\s+\S/.test(line) && line.length >= 16) {
      conditions.push(line.slice(0, 600));
    }
  }

  const firstPage = index.pages[0]?.pageNumber ?? 1;
  return [
    {
      id: `approval-${instrumentNumber.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      instrumentNumber,
      revision: revMatch ? revMatch[1].trim() : index.metadata.manualVersion,
      holder: holderMatch ? holderMatch[1].trim() : index.metadata.operatorName,
      arn: arnMatch ? arnMatch[1].trim() : '',
      allows,
      area: areaMatch ? areaMatch[1].trim() : `${index.metadata.country} · ${index.metadata.region}`,
      startDate: startMatch ? startMatch[1].trim() : '',
      expiryDate: expiryMatch ? expiryMatch[1].trim() : '',
      conditions: Array.from(new Set(conditions)).slice(0, 40),
      approvedAircraft: Array.from(new Set(approvedAircraft)).slice(0, 20),
      confirmedByUser: false,
      sourceDocument: index.metadata.manualTitle,
      sourcePage: firstPage,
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
          (p) => !isEmergencyDialString(p) && cleanDialString(p) !== null,
        );
        const dateApproved =
          afterRole.match(/\b(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}|\d{1,2}[/-]\d{1,2}[/-]\d{4})\b/)?.[1] ?? '';
        const namePart = afterRole
          .split(/\s{2,}|\t|\||ARN\b|Email\b|Phone\b/i)[0]
          ?.replace(/\b\d{6,8}\b/, '')
          .trim() ?? '';
        if (namePart && /[A-Za-z]{2,}/.test(namePart) && namePart.length <= 80) {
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
            (token) => !/^\d{4}-\d{2}-\d{2}$/.test(token) && !/^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(token),
          );
      const nonEmergencyPhones = rawPhones.filter((p) => {
        if (isEmergencyDialString(p)) {
          warnings.push('Emergency number 000 appeared in a contact table and was excluded. Use the device dialler for emergency calls.');
          return false;
        }
        return cleanDialString(p) !== null;
      });

      const isAtsb = /\bATSB\b|1800\s*011\s*034/i.test(line);
      if (nonEmergencyPhones.length > 0 && line.length <= 220) {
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

      // Verbatim requirements (separating operation vs condition)
      if (
        line.length >= 30 &&
        /\b(?:must|shall|required|prohibited|only\s+permitted|not\s+operate)\b/i.test(line)
      ) {
        const op = detectOperationInText(line) ?? 'VLOS';
        const cond = detectConditionInText(line);
        const group = detectRequirementGroup(line);
        const figures = Array.from(
          line.matchAll(/\b\d+(?:[.,]\d+)?\s*(?:m|metres?|ft|feet|km|nm|kt|knots|%)\b/gi),
          (m) => m[0],
        );
        if (requirements.length < 120) {
          seq += 1;
          requirements.push({
            id: makeId('req', seq),
            operation: op,
            condition: cond,
            group,
            heading: line.slice(0, 72),
            exactWording: line.slice(0, 1000),
            figuresWithUnits: Array.from(new Set(figures)).slice(0, 10),
            sourceDocument: index.metadata.manualTitle,
            sourcePage: page.pageNumber,
            status: 'Procedures only',
          });
        }
      }
    }
  }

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

/** Merges a newly extracted ReOC record into an existing record for the same operator without shadowing earlier documents. */
export function mergeReocRecords(
  existing: ReocRecord,
  incoming: ReocRecord,
  now = new Date(),
): ReocRecord {
  const mergedIdentity: ReocIdentity = {
    legalName: incoming.identity.legalName || existing.identity.legalName,
    tradingName: incoming.identity.tradingName || existing.identity.tradingName,
    arn: incoming.identity.arn || existing.identity.arn,
    abnOrAcn: incoming.identity.abnOrAcn || existing.identity.abnOrAcn,
    reocNumber: incoming.identity.reocNumber || existing.identity.reocNumber,
    reocRevision: incoming.identity.reocRevision || existing.identity.reocRevision,
    effectiveDate: incoming.identity.effectiveDate || existing.identity.effectiveDate,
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

  // Merge approvals by instrumentNumber, preserving user confirmation on existing instruments
  const approvalMap = new Map<string, ReocApproval>();
  for (const a of existing.approvals) {
    approvalMap.set(a.instrumentNumber.toLowerCase(), { ...a });
  }
  for (const a of incoming.approvals) {
    const key = a.instrumentNumber.toLowerCase();
    const prev = approvalMap.get(key);
    approvalMap.set(key, prev ? { ...a, confirmedByUser: prev.confirmedByUser || a.confirmedByUser } : { ...a });
  }
  const approvals = Array.from(approvalMap.values()).slice(0, 40);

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

export function buildReocRecordFromExtraction(input: {
  linkedReocLabel: string;
  index: ManualAnalysisIndex;
  extraction: ReocExtractionResult;
  acceptedContacts: ReocContact[];
  now?: Date;
}): ReocRecord {
  const now = input.now ?? new Date();
  const statuses = {} as ReocRecord['operationStatuses'];
  for (const op of REOC_OPERATIONS) {
    statuses[op] = computeOperationStatus({
      operation: op,
      approvals: input.extraction.approvals,
      listedInManual: input.extraction.listedApprovalsInManual.includes(op),
      hasProcedures: input.extraction.requirements.some((r) => r.operation === op),
      missingInContents: input.extraction.missingSectionsFromContents.includes(op),
      now,
    });
  }

  return {
    id: newReocId(),
    linkedReocLabel: input.linkedReocLabel.trim(),
    operatingAgency: input.extraction.operatingAgency,
    reocHolder: input.extraction.reocHolder,
    identity: input.extraction.identity,
    keyPeople: input.extraction.keyPeople,
    contacts: input.acceptedContacts,
    approvals: input.extraction.approvals,
    requirements: input.extraction.requirements,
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
    disagreements: input.extraction.disagreements,
    updatedAt: now.toISOString(),
  };
}
