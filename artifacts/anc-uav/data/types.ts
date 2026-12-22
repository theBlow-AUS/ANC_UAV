export type ContentState =
  | 'review-required'
  | 'user-imported-unverified';

// Navigation packs have a separate versioned, runtime-validated contract.
export type { NavigationPack, NavigationPlace, NavigationFrequency } from './navigation-pack';

export type PackDocument = {
  id: string;
  title: string;
  source: string;
  version: string;
  category: 'quick-reference' | 'manual' | 'policy';
  sections: Array<{ heading: string; body: string }>;
};

export type PackRule = {
  id: string;
  title: string;
  sourceDocumentId: string;
  sourceReference: string;
  statement: string;
};

export type PackChecklist = {
  id: string;
  title: string;
  sourceDocumentId: string;
  items: Array<{ id: string; label: string; sourceReference: string }>;
};

export type AgencyContentPack = {
  id: string;
  packId: string;
  name: string;
  issuer: string;
  jurisdiction: { country: string; region: string; area?: string };
  version: string;
  sourceNote: string;
  rightsSummary: string;
  contentState: ContentState;
  installedAt: string;
  isBuiltIn: boolean;
  sourceFileUri?: string;
  documents: PackDocument[];
  rules: PackRule[];
  checklists: PackChecklist[];
};

export type LocalDocument = {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  issuer: string;
  jurisdiction: string;
  localUri: string;
  importedAt: string;
  contentState: 'user-imported-unverified';
  manualMetadata?: ManualSourceMetadata;
  analysisIndexUri?: string;
  analysisStatus?: 'not-analyzed' | 'ready' | 'failed';
  analysisError?: string;
};

export type ManualSourceMetadata = {
  operatorName: string;
  reocLabel: string;
  sourceIssuer: string;
  manualTitle: string;
  manualVersion: string;
  country: string;
  region: string;
  effectiveDateNote: string;
  rightsNote: string;
  rightsConfirmed: boolean;
  documentSetId?: string;
  documentSetLabel?: string;
  partNumber?: number;
  partCount?: number;
};

export type ManualPageMethod =
  | 'embedded-text'
  | 'vision-ocr'
  | 'embedded-and-ocr'
  | 'plain-text'
  | 'word-xml'
  | 'empty';

export type ExtractedManualPage = {
  pageNumber: number | null;
  method: ManualPageMethod;
  text: string;
  imageCoverage?: number;
  ocrSkippedImageHeavy?: boolean;
};

export type ManualCandidateKind =
  | 'rule'
  | 'procedure'
  | 'checklist'
  | 'communications'
  | 'operating-figure';

export type ManualCandidateStatus = 'review-required' | 'accepted' | 'discarded';

export type ManualCandidate = {
  id: string;
  kind: ManualCandidateKind;
  title: string;
  proposedText: string;
  evidenceText: string;
  pageNumber: number | null;
  section: string;
  sourceReference: string;
  status: ManualCandidateStatus;
  possibleConflictWith: string[];
};

export type ManualProfileReviewChoices = {
  documentClass?: 'own-manual' | 'reference-only';
  updatedAt: string;
  chosenFields?: Partial<Record<'maxHeightM' | 'peopleM' | 'verticalFt' | 'horizontalM', {
    mode: 'use' | 'edit' | 'blank' | 'prior-version';
    value: string;
    pageNumber: number | null;
  }>>;
};

export type ManualAnalysisIndex = {
  schemaVersion: 1;
  documentId: string;
  sourceFileName: string;
  sourceMimeType: string;
  extractionMethod: 'pdf' | 'text' | 'docx';
  createdAt: string;
  metadata: ManualSourceMetadata;
  pages: ExtractedManualPage[];
  candidates: ManualCandidate[];
  reviewCount: number;
  warnings: string[];
  profileReviewChoices?: ManualProfileReviewChoices;
};

export type ManualPackDraft = {
  schemaVersion: 1;
  packId: string;
  name: string;
  issuer: string;
  jurisdiction: { country: string; region: string };
  version: string;
  sourceNote: string;
  rightsSummary: string;
  documents: PackDocument[];
  rules: PackRule[];
  checklists: PackChecklist[];
};

export type IncidentFrequency = {
  id: string;
  packId: string;
  incident: string;
  sector: string;
  frequencyMHz: string;
  assignedBy: string;
  validity: string;
  enteredAt: string;
};

export type VaultProvider = 'naips' | 'airservices' | 'casa';

export type AppData = {
  packs: AgencyContentPack[];
  activePackId: string;
  localDocuments: LocalDocument[];
  incidentFrequencies: IncidentFrequency[];
  savedVaultProviders: VaultProvider[];
};
