import { z } from 'zod';
import { isEmergencyDialString } from './ui-store';

export const REOC_RECORDS_KEY = 'anc-uav.reoc-records.v1';
export const REOC_EXPORT_FORMAT = 'anc-uav.reoc-records';
export const REOC_RECORDS_SCHEMA_VERSION = 2;
export const REOC_EXPIRY_WARNING_DAYS = 60;

export const REOC_OPERATIONS = [
  'VLOS',
  'EVLOS class 1',
  'EVLOS class 2',
  'BVLOS',
  'night',
] as const;
export type ReocOperation = (typeof REOC_OPERATIONS)[number];

export const REOC_CONDITIONS = [
  'none',
  'OCTA',
  'controlled airspace',
  'near an aerodrome',
  'above 400 ft AGL',
  'within 30 m of people',
  'rain',
  'emergency services',
] as const;
export type ReocCondition = (typeof REOC_CONDITIONS)[number];

export const REOC_REQUIREMENT_GROUPS = [
  'approval needed',
  'pilot',
  'crew and observers',
  'aircraft and equipment',
  'distance and height',
  'weather',
  'airspace and radio',
  'before flight',
  'if something goes wrong',
  'records',
  'Unsorted',
] as const;
export type ReocRequirementGroup = (typeof REOC_REQUIREMENT_GROUPS)[number];

export const REOC_OPERATION_STATUSES = [
  'Approval on file',
  'Listed only',
  'Procedures only',
  'Not supplied',
  'Not mentioned',
] as const;
export type ReocOperationStatus = (typeof REOC_OPERATION_STATUSES)[number];

const id = z.string().min(1).max(120);
const shortText = z.string().max(240);
const longText = z.string().max(2000);
const pageRef = z.number().int().min(1).max(5000).nullable();

const identitySchema = z.object({
  legalName: shortText,
  tradingName: shortText,
  arn: shortText,
  abnOrAcn: shortText,
  reocNumber: shortText,
  reocRevision: shortText,
  effectiveDate: shortText,
  expiryDate: shortText,
  address: z.string().max(500),
  phone: shortText,
  email: shortText,
  sourceDocument: shortText,
  sourcePage: pageRef,
}).strict();

const keyPersonSchema = z.object({
  id,
  position: shortText,
  name: shortText,
  arn: shortText,
  dateApproved: shortText,
  phone: shortText,
  email: shortText,
  sourceDocument: shortText,
  sourcePage: pageRef,
  documentDate: shortText,
  possiblyOutOfDate: z.boolean(),
  exactWording: longText,
  enteredByUser: z.boolean().optional(),
}).strict();

const contactSchema = z.object({
  id,
  nameOrRole: shortText,
  number: shortText.refine((n) => !isEmergencyDialString(n), 'Emergency number 000 cannot be saved in ANC UAV.'),
  whenToUse: shortText,
  hours: shortText,
  isReportingContact: z.boolean(),
  sourceDocument: shortText,
  sourcePage: pageRef,
  documentDate: shortText,
  possiblyOutOfDate: z.boolean(),
  exactWording: longText,
  enteredByUser: z.boolean().optional(),
}).strict();

const approvalSchema = z.object({
  id,
  instrumentNumber: shortText,
  revision: shortText,
  holder: shortText,
  arn: shortText,
  allows: z.enum(REOC_OPERATIONS),
  area: shortText,
  startDate: shortText,
  expiryDate: shortText,
  conditions: z.array(longText).max(60),
  approvedAircraft: z.array(shortText).max(40),
  confirmedByUser: z.boolean(),
  superseded: z.boolean().optional(),
  needsReconfirmation: z.boolean().optional(),
  sourceDocument: shortText,
  sourcePage: pageRef,
  exactWording: longText,
  enteredByUser: z.boolean().optional(),
}).strict();

const requirementSchema = z.object({
  id,
  operation: z.enum([...REOC_OPERATIONS, 'Unsorted']),
  condition: z.enum(REOC_CONDITIONS),
  group: z.enum(REOC_REQUIREMENT_GROUPS),
  heading: shortText,
  exactWording: longText,
  figuresWithUnits: z.array(z.string().max(80)).max(20),
  sourceDocument: shortText,
  sourcePage: pageRef,
  status: z.enum(REOC_OPERATION_STATUSES),
  precedenceNote: shortText.optional(),
  enteredByUser: z.boolean().optional(),
}).strict();

const sourceDocSchema = z.object({
  documentId: id,
  title: shortText,
  version: shortText,
  date: shortText,
  suppliedPages: z.number().int().min(0).max(5000),
  statedTotalPages: z.number().int().min(0).max(5000).nullable(),
}).strict();

const disagreementSchema = z.object({
  id,
  topic: shortText,
  firstStatement: longText,
  firstSource: shortText,
  secondStatement: longText,
  secondSource: shortText,
  precedenceWording: longText.optional(),
}).strict();

const operationStatusesSchema = z.object({
  VLOS: z.enum(REOC_OPERATION_STATUSES),
  'EVLOS class 1': z.enum(REOC_OPERATION_STATUSES),
  'EVLOS class 2': z.enum(REOC_OPERATION_STATUSES),
  BVLOS: z.enum(REOC_OPERATION_STATUSES),
  night: z.enum(REOC_OPERATION_STATUSES),
}).strict();

export const reocRecordSchema = z.object({
  id,
  linkedReocLabel: shortText,
  operatingAgency: shortText,
  reocHolder: shortText,
  identity: identitySchema,
  keyPeople: z.array(keyPersonSchema).max(60),
  contacts: z.array(contactSchema).max(80),
  approvals: z.array(approvalSchema).max(40),
  requirements: z.array(requirementSchema).max(1000),
  operationStatuses: operationStatusesSchema,
  documents: z.array(sourceDocSchema).max(40),
  disagreements: z.array(disagreementSchema).max(40),
  updatedAt: z.string().max(80),
}).strict();

export const reocRecordsDocSchema = z.object({
  version: z.literal(REOC_RECORDS_SCHEMA_VERSION),
  revision: z.number().int().nonnegative(),
  records: z.array(reocRecordSchema).max(50),
}).strict();

export type ReocIdentity = z.infer<typeof identitySchema>;
export type ReocKeyPerson = z.infer<typeof keyPersonSchema>;
export type ReocContact = z.infer<typeof contactSchema>;
export type ReocApproval = z.infer<typeof approvalSchema>;
export type ReocRequirement = z.infer<typeof requirementSchema>;
export type ReocSourceDocument = z.infer<typeof sourceDocSchema>;
export type ReocDisagreement = z.infer<typeof disagreementSchema>;
export type ReocRecord = z.infer<typeof reocRecordSchema>;
export type ReocRecordsDoc = z.infer<typeof reocRecordsDocSchema>;

export function emptyReocRecordsDoc(): ReocRecordsDoc {
  return { version: REOC_RECORDS_SCHEMA_VERSION, revision: 0, records: [] };
}

export function createBlankReocRecord(linkedReocLabel: string, reocHolder = ''): ReocRecord {
  const cleanLabel = linkedReocLabel.trim();
  const now = new Date().toISOString();
  return {
    id: newReocId(),
    linkedReocLabel: cleanLabel,
    operatingAgency: cleanLabel,
    reocHolder: reocHolder.trim() || cleanLabel,
    identity: {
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
      sourceDocument: 'Entered by you',
      sourcePage: null,
    },
    keyPeople: [],
    contacts: [],
    approvals: [],
    requirements: [],
    operationStatuses: {
      VLOS: 'Not mentioned',
      'EVLOS class 1': 'Not mentioned',
      'EVLOS class 2': 'Not mentioned',
      BVLOS: 'Not mentioned',
      night: 'Not mentioned',
    },
    documents: [],
    disagreements: [],
    updatedAt: now,
  };
}

export function newReocId() {
  return 'reoc-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

export function normaliseReocLabel(text: string) {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function readReocRecords(raw: string): ReocRecordsDoc {
  if (raw.length > 3_000_000) {
    throw new Error('Saved ReOC record data exceeds the supported size.');
  }
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Saved ReOC record data is invalid.');
  }
  const doc = parsed as Record<string, unknown>;
  if (doc.version === 1 && Array.isArray(doc.records)) {
    // Legacy merges may have carried confirmation onto a different instrument revision.
    // Reset once on migration so the user can reconfirm the exact revision on file.
    const records = doc.records.map((record) => {
      if (!record || typeof record !== 'object' || Array.isArray(record)) return record;
      const value = record as Record<string, unknown>;
      if (!Array.isArray(value.approvals)) return record;
      return {
        ...value,
        approvals: value.approvals.map((approval) => {
          if (!approval || typeof approval !== 'object' || Array.isArray(approval)) return approval;
          const item = approval as Record<string, unknown>;
          const wasConfirmed = item.confirmedByUser === true;
          return {
            ...item,
            confirmedByUser: false,
            ...(wasConfirmed ? { needsReconfirmation: true } : {}),
          };
        }),
      };
    });
    const migrated = reocRecordsDocSchema.parse({
      ...doc,
      version: REOC_RECORDS_SCHEMA_VERSION,
      records,
    });
    for (const record of migrated.records) {
      for (const op of REOC_OPERATIONS) {
        const previousStatus = record.operationStatuses[op];
        record.operationStatuses[op] = computeOperationStatus({
          operation: op,
          approvals: record.approvals,
          listedInManual: previousStatus === 'Listed only' || previousStatus === 'Approval on file',
          hasProcedures: record.requirements.some((r) => r.operation === op),
          missingInContents: previousStatus === 'Not supplied',
        });
      }
    }
    return migrated;
  }
  return reocRecordsDocSchema.parse(parsed);
}

export function hasPendingReconfirmations(doc: ReocRecordsDoc | null): boolean {
  if (!doc) return false;
  return doc.records.some((record) =>
    record.approvals.some((approval) => approval.needsReconfirmation === true),
  );
}

export function findLinkedReocRecord(
  doc: ReocRecordsDoc | null,
  profileReoc: string | null | undefined,
): ReocRecord | null {
  if (!doc || !profileReoc?.trim()) return null;
  const target = normaliseReocLabel(profileReoc);
  return (
    doc.records.find(
      (record) =>
        normaliseReocLabel(record.linkedReocLabel) === target ||
        normaliseReocLabel(record.identity.reocNumber) === target ||
        normaliseReocLabel(record.reocHolder) === target,
    ) ?? null
  );
}

export function parseAustralianDate(raw: string): Date | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  // ISO YYYY-MM-DD
  const iso = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const d = new Date(Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])));
    return !Number.isNaN(d.getTime()) &&
      d.getUTCFullYear() === Number(iso[1]) &&
      d.getUTCMonth() === Number(iso[2]) - 1 &&
      d.getUTCDate() === Number(iso[3])
      ? d
      : null;
  }

  // DD Month YYYY (e.g. 30 April 2029)
  const months = [
    'january', 'february', 'march', 'april', 'may', 'june',
    'july', 'august', 'september', 'october', 'november', 'december',
  ];
  const dmyWord = cleaned.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/);
  if (dmyWord) {
    const day = Number(dmyWord[1]);
    const monthStr = dmyWord[2].toLowerCase();
    const monthIdx = months.findIndex((m) => m.startsWith(monthStr.slice(0, 3)));
    const year = Number(dmyWord[3]);
    if (monthIdx >= 0 && day >= 1 && day <= 31) {
      const d = new Date(Date.UTC(year, monthIdx, day));
      return !Number.isNaN(d.getTime()) &&
        d.getUTCFullYear() === year &&
        d.getUTCMonth() === monthIdx &&
        d.getUTCDate() === day
        ? d
        : null;
    }
  }

  // DD/MM/YYYY
  const dmySlash = cleaned.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmySlash) {
    const day = Number(dmySlash[1]);
    const month = Number(dmySlash[2]);
    const year = Number(dmySlash[3]);
    const d = new Date(Date.UTC(year, month - 1, day));
    return !Number.isNaN(d.getTime()) &&
      d.getUTCFullYear() === year &&
      d.getUTCMonth() === month - 1 &&
      d.getUTCDate() === day
      ? d
      : null;
  }

  return null;
}

export type ExpiryState = {
  state: 'expired' | 'expiring-soon' | 'valid' | 'unknown';
  daysRemaining: number | null;
  message: string;
};

export function approvalExpiryStatus(expiryDate: string, now = new Date()): ExpiryState {
  const parsed = parseAustralianDate(expiryDate);
  if (!parsed) {
    return {
      state: 'unknown',
      daysRemaining: null,
      message: 'Expiry not readable: check the original instrument.',
    };
  }
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const diffDays = Math.floor((parsed.getTime() - todayUtc) / 86_400_000);
  if (diffDays < 0) {
    return {
      state: 'expired',
      daysRemaining: diffDays,
      message: `Expired ${Math.abs(diffDays)} day${Math.abs(diffDays) === 1 ? '' : 's'} ago (${expiryDate}).`,
    };
  }
  if (diffDays <= REOC_EXPIRY_WARNING_DAYS) {
    return {
      state: 'expiring-soon',
      daysRemaining: diffDays,
      message: `Expires in ${diffDays} day${diffDays === 1 ? '' : 's'} (${expiryDate}).`,
    };
  }
  return {
    state: 'valid',
    daysRemaining: diffDays,
    message: `Expires ${expiryDate} (${diffDays} days remaining).`,
  };
}

export function computeOperationStatus(input: {
  operation: ReocOperation;
  approvals: ReocApproval[];
  listedInManual: boolean;
  hasProcedures: boolean;
  missingInContents: boolean;
  now?: Date;
}): ReocOperationStatus {
  const matchingApprovals = input.approvals.filter((a) => a.allows === input.operation);
  const confirmedValid = matchingApprovals.some((a) => {
    if (!a.confirmedByUser || a.superseded) return false;
    const expiry = approvalExpiryStatus(a.expiryDate, input.now);
    return expiry.state === 'valid' || expiry.state === 'expiring-soon';
  });
  if (confirmedValid) return 'Approval on file';
  if (input.listedInManual || matchingApprovals.length > 0) return 'Listed only';
  if (input.missingInContents) return 'Not supplied';
  if (input.hasProcedures) return 'Procedures only';
  return 'Not mentioned';
}

/** Separate warned export for ReOC records. Personal names, phone numbers and ARNs stay OUT of ordinary profile backups. */
export function exportReocRecords(doc: ReocRecordsDoc, now = new Date()): string {
  return JSON.stringify(
    {
      format: REOC_EXPORT_FORMAT,
      formatVersion: 1,
      exportedAt: now.toISOString(),
      privacyWarning:
        'WARNING: This file contains personal names, phone numbers, email addresses, and CASA ARNs extracted from operator manuals and approval instruments. Store and share carefully. Records are unverified declarations and do not represent operational clearance.',
      records: doc.records,
    },
    null,
    2,
  );
}
