export const CASA_BASICS_CHECKED_DATE = '22 December 2026';

export const CASA_BASICS_SOURCES = [
  'https://www.casa.gov.au/node/566',
  'https://www.casa.gov.au/drones/drone-rules/flying-near-airports',
] as const;

export const CASA_BASICS = {
  heading: 'CASA basic rules: summary',
  label: `CASA basic rules, checked ${CASA_BASICS_CHECKED_DATE}`,
  checkedDate: CASA_BASICS_CHECKED_DATE,
  sources: CASA_BASICS_SOURCES,
  sourceNote:
    'Checked against CASA Drone safety rules (https://www.casa.gov.au/node/566) and Flying near airports (https://www.casa.gov.au/drones/drone-rules/flying-near-airports, updated 30 October 2026).',
  disclaimer:
    'Rules change and local limits may apply. Check a CASA-verified drone safety app before flying.',
  rules: [
    'No higher than 120 m above ground level',
    'At least 30 m from other people, and never over them (and not in populous areas)',
    'Keep it in sight with your own eyes, by day, clear of cloud, fog and smoke',
    'One drone at a time',
    'Not over or near emergency operations',
    'Over 250 g: not within 5.5 km (3 NM) of a controlled airport, or in its runway approach and departure paths (up to 7 km; max 90 m between 7 km and 8.5 km)',
    '250 g or less: up to 45 m within 5.5 km of a controlled airport, but not over or in runway approach and departure paths and not within the airport boundary',
    'Non-controlled airports (within 5.5 km) and helicopter landing sites (within 1.4 km): you can fly there, but if you become aware of a crewed aircraft, do not launch, move clear of its path and land as soon as you safely can.',
  ] as readonly string[],
  crewedAircraftNearby:
    'Do not launch. If you are flying, move clear of its path and land as soon as you safely can.',
  recreationalRadioNote:
    'Recreational drone rules do not require or authorise aviation VHF radio transmissions. Use a CASA-verified drone safety app and keep clear of crewed aircraft.',
} as const;
