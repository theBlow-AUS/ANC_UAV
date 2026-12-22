import type { AgencyContentPack } from './types';

export const GENERAL_REFERENCE_PACK_ID = 'au-general-reference';

export const GENERAL_REFERENCE_PACK: AgencyContentPack = {
  id: GENERAL_REFERENCE_PACK_ID,
  packId: GENERAL_REFERENCE_PACK_ID,
  name: 'General reference',
  issuer: 'ANC UAV',
  jurisdiction: { country: 'Australia', region: 'General reference' },
  version: '1.0',
  sourceNote:
    'General navigation and weather shorthand only. Not an operator manual, airspace dataset, or operating clearance.',
  rightsSummary:
    'Built-in general reference shorthand. Import your own operator manuals and content packs locally on device.',
  contentState: 'review-required',
  installedAt: 'Bundled reference',
  isBuiltIn: true,
  documents: [
    {
      id: 'general-reference-shorthand',
      title: 'Navigation & weather shorthand',
      source: 'ANC UAV general reference',
      version: '1.0',
      category: 'quick-reference',
      sections: [],
    },
  ],
  rules: [],
  checklists: [],
};

export type ReferenceSection = {
  heading: string;
  subtitle: string;
  entries: ReadonlyArray<readonly [string, string]>;
  source: string;
};

export const GENERAL_REFERENCE_SECTIONS: ReadonlyArray<ReferenceSection> = [
  {
    heading: 'Navigation reference',
    subtitle: 'Common Australian airspace classes and special-use areas',
    entries: [
      ['Class C / Class D', 'Controlled airspace — air traffic control clearance and approvals apply'],
      ['Restricted area (R)', 'Entry restricted by conditions — check current charts and NOTAMs'],
      ['Danger area (D)', 'Potential hazard to flight — check current charts, ERSA and NOTAMs'],
    ],
    source: 'General legend only, not a live or complete airspace dataset.',
  },
  {
    heading: 'Weather shorthand',
    subtitle: 'Common METAR / TAF abbreviations',
    entries: [
      ['CAVOK / VMC', 'Ceiling and visibility OK / visual meteorological conditions'],
      ['Cloud cover', 'FEW 1–2 oktas · SCT 3–4 · BKN 5–7 · OVC 8'],
      ['Hazards', 'TS thunderstorm · RA rain · SH showers · FG fog'],
    ],
    source: 'Reference shorthand only. Use current official weather products.',
  },
];

export type SampleRadioScript = {
  id: 'ctaf' | 'twr' | 'air' | 'end';
  title: string;
  when: string;
  fields: ReadonlyArray<readonly [string, string]>;
  build: (values: Record<string, string>) => string;
};

export const SAMPLE_RADIO_SCRIPTS_LABEL = 'Sample wording, not from your manual';

/** Single source of truth for sample aviation radio scripts. */
export const SAMPLE_RADIO_SCRIPTS: ReadonlyArray<SampleRadioScript> = [
  {
    id: 'ctaf',
    title: 'CTAF blind broadcast',
    when: 'Sample wording for licensed operators near an uncontrolled aerodrome or HLS.',
    fields: [
      ['loc', 'Location'],
      ['ref', 'Distance / bearing from landmark'],
      ['time', 'Duration'],
    ],
    build: (v) =>
      `${v.loc} Traffic, Uncrewed RPA, operating ${v.ref}, surface to 400 feet. Operations continuing for the next ${v.time}, ${v.loc}.`,
  },
  {
    id: 'twr',
    title: 'Tower clearance request',
    when: 'Sample wording for authorised operators near a towered aerodrome.',
    fields: [
      ['tower', 'Tower name'],
      ['id', 'Your name / ID'],
      ['loc', 'Location'],
      ['dur', 'Duration'],
    ],
    build: (v) =>
      `${v.tower}, Uncrewed RPA ${v.id}, request clearance to operate at ${v.loc}, surface to 400 feet, for ${v.dur}.`,
  },
  {
    id: 'air',
    title: 'Traffic avoidance',
    when: 'Sample wording when crewed aircraft are nearby and radio contact is authorised.',
    fields: [
      ['cs', 'Aircraft callsign'],
      ['alt', 'Altitude'],
      ['loc', 'Location'],
    ],
    build: (v) =>
      `${v.cs}, Uncrewed RPA, I have you in sight. I am descending to surface / holding at ${v.alt} at ${v.loc} to remain clear.`,
  },
  {
    id: 'end',
    title: 'Operations complete',
    when: 'Sample wording when landed and operations are finished.',
    fields: [['loc', 'Location']],
    build: (v) =>
      `${v.loc} Traffic / Tower, Uncrewed RPA has landed and operations are complete, ${v.loc}.`,
  },
];
