import type { ReocOperation, ReocRecord } from '../lib/reoc-records';

export const DEMO_BANNER_TEXT = 'DEMO: not for flight';

export const DEMO_OPERATOR = 'Example Drone Services (demo)';
export const DEMO_PROFILE_NAME = 'Baseline VLOS';
export const DEMO_MANUAL = 'Demo Operations Manual, version 1.0';

export const DEMO_LIMITS = {
  maxHeightM: 120,
  peopleM: 30,
  verticalFt: 500,
  horizontalM: 1500,
  aerodromes: 'Check and approval steps within 3 NM (5.5 km)',
  conditions: 'Day, in sight, visibility 5,000 m or more',
  windAndTemperature: "Within the aircraft maker's limits",
  battery: 'Land with at least 30%',
} as const;

export const DEMO_AIRCRAFT = [
  {
    id: 'demo-small-drone',
    name: 'Small drone (sample)',
    distanceM: 500,
    source: 'Demo example only — not for flight.',
  },
  {
    id: 'demo-medium-drone',
    name: 'Medium drone (sample)',
    distanceM: 1000,
    source: 'Demo example only — not for flight.',
  },
] as const;

export const DEMO_PROCEDURES: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: 'Crewed aircraft nearby',
    body: 'Reduce height, increase the distance, land if separation is not assured, tell the crew.',
  },
  {
    title: 'Lost sight or fly-away',
    body: 'Return to home; if that fails, cancel automation and fly back manually; land; end the flight as the maker directs if it cannot be controlled.',
  },
  {
    title: 'Lost radio contact during a coordinated job',
    body: 'Land, try the agreed alternative, do not resume until contact is restored.',
  },
  {
    title: 'Any emergency',
    body: 'Keep control, move to a safe place, land.',
  },
  {
    title: 'After an incident',
    body: 'Make the area safe, tell the Chief Remote Pilot, record it, check whether it must be reported to the ATSB.',
  },
];

/** Described only in words — never includes a transmit-capable frequency number. */
export const DEMO_FREQUENCY_EXAMPLES: ReadonlyArray<{ label: string; detail: string }> = [
  {
    label: "Example: your agency's FCTAF",
    detail: 'Standing frequency entered by your operator for routine coordination.',
  },
  {
    label: 'Example: incident-assigned frequency',
    detail: 'Recorded for a specific job and shown above standing frequencies.',
  },
  {
    label: 'Example: crew UHF CB or agency radio channel',
    detail: 'Local ground-crew channel name or UHF CB number entered by you.',
  },
];

const DEMO_OPERATION_STATUSES: Record<ReocOperation, 'Approval on file' | 'Listed only' | 'Procedures only' | 'Not supplied' | 'Not mentioned'> = {
  VLOS: 'Procedures only',
  'EVLOS class 1': 'Not mentioned',
  'EVLOS class 2': 'Not mentioned',
  BVLOS: 'Not mentioned',
  night: 'Not mentioned',
};

/** Built-in read-only demo ReOC record. Kept outside saved stores so it is never exported, backed up, or edited. */
export const DEMO_REOC_RECORD: ReocRecord = {
  id: 'demo-reoc-record',
  linkedReocLabel: DEMO_OPERATOR,
  operatingAgency: DEMO_OPERATOR,
  reocHolder: DEMO_OPERATOR,
  identity: {
    legalName: DEMO_OPERATOR,
    tradingName: '',
    arn: '',
    abnOrAcn: '',
    reocNumber: '',
    reocRevision: 'Demo',
    effectiveDate: '',
    expiryDate: '',
    address: '',
    phone: '',
    email: '',
    sourceDocument: DEMO_MANUAL,
    sourcePage: 1,
  },
  keyPeople: [
    {
      id: 'demo-role-crp',
      position: 'Chief Remote Pilot',
      name: 'Add your Chief Remote Pilot',
      arn: '',
      dateApproved: '',
      phone: '',
      email: '',
      sourceDocument: DEMO_MANUAL,
      sourcePage: 2,
      documentDate: '',
      possiblyOutOfDate: false,
      exactWording: 'Demo placeholder role — no real person or ARN.',
    },
    {
      id: 'demo-role-mc',
      position: 'Maintenance Controller',
      name: 'Add your Maintenance Controller',
      arn: '',
      dateApproved: '',
      phone: '',
      email: '',
      sourceDocument: DEMO_MANUAL,
      sourcePage: 2,
      documentDate: '',
      possiblyOutOfDate: false,
      exactWording: 'Demo placeholder role — no real person or ARN.',
    },
  ],
  contacts: [
    {
      id: 'demo-contact-crp',
      nameOrRole: 'Chief Remote Pilot',
      number: 'Add your number',
      whenToUse: 'Operational queries and post-incident notification',
      hours: '',
      isReportingContact: false,
      sourceDocument: DEMO_MANUAL,
      sourcePage: 3,
      documentDate: '',
      possiblyOutOfDate: false,
      exactWording: 'Demo role entry — add your own operator contact number.',
    },
    {
      id: 'demo-contact-ops',
      nameOrRole: 'Operations Desk / Duty Officer',
      number: 'Add your number',
      whenToUse: 'Job coordination and radio contingency',
      hours: '',
      isReportingContact: false,
      sourceDocument: DEMO_MANUAL,
      sourcePage: 3,
      documentDate: '',
      possiblyOutOfDate: false,
      exactWording: 'Demo role entry — add your own operator contact number.',
    },
  ],
  approvals: [],
  operationStatuses: DEMO_OPERATION_STATUSES,
  requirements: [
    {
      id: 'demo-req-1',
      operation: 'VLOS',
      condition: 'none',
      group: 'before flight',
      heading: 'Pre-flight checks (demo)',
      exactWording: 'Confirm aircraft maker wind and temperature limits and set battery return threshold so the aircraft lands with at least 30%.',
      figuresWithUnits: ['30%'],
      sourceDocument: DEMO_MANUAL,
      sourcePage: 4,
      status: 'Procedures only',
    },
    {
      id: 'demo-req-2',
      operation: 'VLOS',
      condition: 'none',
      group: 'distance and height',
      heading: 'Separation & visibility (demo)',
      exactWording: 'Operate by day in visual line of sight with at least 5,000 m visibility, staying at least 30 m from people and within 120 m AGL.',
      figuresWithUnits: ['5,000 m', '30 m', '120 m'],
      sourceDocument: DEMO_MANUAL,
      sourcePage: 5,
      status: 'Procedures only',
    },
  ],
  documents: [
    {
      documentId: 'demo-doc-1',
      title: DEMO_MANUAL,
      version: '1.0',
      date: '',
      suppliedPages: 5,
      statedTotalPages: null,
    },
  ],
  disagreements: [],
  updatedAt: '2026-12-22T00:00:00.000Z',
};
