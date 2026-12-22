import type { MetBlock } from './met-briefing';

type DecodedGroup = { text: string; consumed: number };

const compassSectors = new Set(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']);

function visibilityValue(value: string): string | null {
  const fraction = value.match(/^(\d+)\/(\d+)$/);
  if (fraction) {
    const numerator = Number(fraction[1]);
    const denominator = Number(fraction[2]);
    if ([2, 4, 8, 16].includes(denominator) && numerator > 0 && numerator < denominator) return value;
    return null;
  }
  return /^\d{1,2}$/.test(value) ? value : null;
}

function statuteUnit(value: string): string {
  const fraction = value.match(/^(\d+)\/(\d+)$/);
  return value === '1' || (fraction && Number(fraction[1]) < Number(fraction[2]))
    ? 'statute mile'
    : 'statute miles';
}

function statuteVisibility(tokens: string[], index: number, allowMissingUnit = false): DecodedGroup | null {
  const first = tokens[index];
  if (!first) return null;
  const packed = first.match(/^(M?)(\d+(?:\/\d+)?)SM$/);
  if (packed && visibilityValue(packed[2])) {
    const qualifier = packed[1] === 'M' ? 'less than ' : '';
    return {
      text: `${qualifier}${packed[2]} ${statuteUnit(packed[2])} (source ${first})`,
      consumed: 1,
    };
  }
  if (allowMissingUnit) {
    const fraction = first.match(/^(M?)(\d+\/\d+)$/);
    if (fraction && visibilityValue(fraction[2])) {
      const qualifier = fraction[1] === 'M' ? 'less than ' : '';
      return {
        text: `${qualifier}${fraction[2]} ${statuteUnit(fraction[2])} (source ${first})`,
        consumed: 1,
      };
    }
    const wholeAndFraction = first.match(/^(M?)(\d+)$/);
    const nextFraction = tokens[index + 1]?.match(/^(\d+\/\d+)(SM)?$/);
    if (wholeAndFraction && nextFraction && visibilityValue(nextFraction[1])) {
      const combined = `${wholeAndFraction[2]} ${nextFraction[1]}`;
      const qualifier = wholeAndFraction[1] === 'M' ? 'less than ' : '';
      return {
        text: `${qualifier}${combined} statute miles (source ${first} ${tokens[index + 1]})`,
        consumed: 2,
      };
    }
    if (wholeAndFraction) {
      const qualifier = wholeAndFraction[1] === 'M' ? 'less than ' : '';
      return {
        text: `${qualifier}${wholeAndFraction[2]} ${statuteUnit(wholeAndFraction[2])} (source ${first})`,
        consumed: 1,
      };
    }
  }
  const wholeAndFraction = first.match(/^(M?)(\d+)$/);
  const nextFractionWithUnit = tokens[index + 1]?.match(/^(\d+\/\d+)SM$/);
  if (wholeAndFraction && nextFractionWithUnit && visibilityValue(nextFractionWithUnit[1])) {
    const combined = `${wholeAndFraction[2]} ${nextFractionWithUnit[1]}`;
    const qualifier = wholeAndFraction[1] === 'M' ? 'less than ' : '';
    return {
      text: `${qualifier}${combined} statute miles (source ${first} ${tokens[index + 1]})`,
      consumed: 2,
    };
  }
  return null;
}

function runwayVisualRange(token: string): string | null {
  // FAA AC 00-45H and the WMO-style NWS example use R[runway]/[limit]value,
  // optional variable range, and optional trend; FT identifies U.S. feet.
  const match = token.match(/^R(\d{2})([LCR])?\/([MP]?)(\d{4})(?:V([MP]?)(\d{4}))?([UDN])?(FT)?$/);
  if (!match || Number(match[1]) < 1 || Number(match[1]) > 36) return null;
  const [, number, side = '', firstQualifier, firstValue, secondQualifier, secondValue, trend, feet] = match;
  const unit = feet ? 'ft' : 'm';
  const limit = (qualifier: string, value: string) =>
    `${qualifier === 'M' ? 'less than ' : qualifier === 'P' ? 'greater than ' : ''}${value} ${unit}`;
  const runway = `${number}${side}`;
  const range = secondValue
    ? `variable between ${limit(firstQualifier, firstValue)} and ${limit(secondQualifier, secondValue)}`
    : limit(firstQualifier, firstValue);
  const trendText = trend === 'U' ? 'rising' : trend === 'D' ? 'falling' : trend === 'N' ? 'with no significant change' : 'with no trend stated';
  return `Runway visual range for runway ${runway}: ${range}; ${trendText} (source ${token}). Not prevailing visibility.`;
}

function directionalMetricVisibility(token: string): string | null {
  const match = token.match(/^(\d{4})(N|NE|E|SE|S|SW|W|NW)$/);
  if (!match) return null;
  const [, value, sector] = match;
  return `Reported minimum horizontal visibility in the ${sector} sector: ${value} m (source ${token}); not prevailing visibility.`;
}

function observationGroup(tokens: string[], index: number, common: (token: string) => string | null): DecodedGroup | null {
  const token = tokens[index];
  const rvr = runwayVisualRange(token);
  if (rvr) return { text: rvr, consumed: 1 };
  const directional = directionalMetricVisibility(token);
  if (directional) return { text: directional, consumed: 1 };
  const statute = statuteVisibility(tokens, index);
  if (statute) {
    const source = statute.text.match(/\(source (.+)\)$/)?.[1] ?? token;
    return {
      text: `Reported prevailing horizontal visibility: ${statute.text.replace(/\s\(source .+\)$/, '')} (source ${source}).`,
      consumed: statute.consumed,
    };
  }
  const decoded = observationToken(token, common);
  return decoded ? { text: decoded, consumed: 1 } : null;
}

function visibilityRemark(tokens: string[], index: number): DecodedGroup | null {
  if (tokens[index] !== 'VIS') return null;
  const next = tokens[index + 1];
  if (!next) return null;

  const variable = next.match(/^(M?)(\d+(?:\/\d+)?)V(M?)(\d+(?:\/\d+)?)(SM)?$/);
  if (variable && visibilityValue(variable[2]) && visibilityValue(variable[4])) {
    const low = `${variable[1] === 'M' ? 'less than ' : ''}${variable[2]}`;
    const high = `${variable[3] === 'M' ? 'less than ' : ''}${variable[4]}`;
    return {
      text: `Variable prevailing visibility remark: ${low} to ${high} statute miles (source VIS ${next}); this is not a forecast.`,
      consumed: 2,
    };
  }

  const sector = next.toUpperCase();
  if (compassSectors.has(sector)) {
    const value = statuteVisibility(tokens, index + 2, true);
    if (value) return {
      text: `Directional visibility in the ${sector} sector: ${value.text.replace(/\s\(source .+\)$/, '')} (source VIS ${sector} ${tokens.slice(index + 2, index + 2 + value.consumed).join(' ')}); not prevailing visibility.`,
      consumed: 2 + value.consumed,
    };
  }

  const value = statuteVisibility(tokens, index + 1, true);
  const location = tokens[index + 1 + (value?.consumed ?? 0)];
  if (value && location && /^(?:RWY\d{2}[LCR]?|CF)$/.test(location)) {
    return {
      text: `Localized visibility remark at ${location}: ${value.text.replace(/\s\(source .+\)$/, '')} (source VIS ${tokens.slice(index + 1, index + 1 + value.consumed + 1).join(' ')}); scope is limited to the stated location, not prevailing visibility.`,
      consumed: 2 + value.consumed,
    };
  }
  return null;
}

/** Deliberately bounded local subset. Unknown groups are never discarded. */
function observationToken(token: string, common: (token: string) => string | null): string | null {
  const temperature = token.match(/^(M?\d{2}|\/\/)\/(M?\d{2}|\/\/)$/);
  if (temperature) {
    const degrees = (value: string) => value === '//' ? 'not reported' : `${value.replace(/^M/, '−')} °C`;
    return `Air temperature: ${degrees(temperature[1])}; dew point: ${degrees(temperature[2])}.`;
  }
  const pressure = token.match(/^(Q|A)(\d{4})$/);
  if (pressure) return pressure[1] === 'Q'
    ? `QNH: ${Number(pressure[2])} hPa.`
    : `Altimeter setting: ${(Number(pressure[2]) / 100).toFixed(2)} inHg (source A group).`;
  const variation = token.match(/^(\d{3})V(\d{3})$/);
  if (variation && Number(variation[1]) <= 360 && Number(variation[2]) <= 360) {
    return `Reported wind direction varying between ${Number(variation[1])}° and ${Number(variation[2])}° true; not a forecast or a vertical wind profile.`;
  }
  if (token === 'VV///') return 'Sky obscured; vertical visibility not available (VV///).';
  if (token === 'NSW') return null; // A trend code, not an observed absence of weather.
  if (token === '9999') return 'Reported prevailing horizontal visibility: 10 km or more.';
  return common(token);
}

export function observationBlocks(
  source: string,
  time: (value: string, minutes: boolean) => string | null,
  common: (token: string) => string | null,
): MetBlock[] {
  const header = source.match(/^(METAR|SPECI)\s+(?:(COR)\s+)?([A-Z]{4})\s+(\d{6})Z(?:\s+([\s\S]*))?$/);
  if (!header || !time(header[4], true)) {
    return [{
      title: 'Observation not interpreted', source,
      lines: ['Unsupported or malformed METAR/SPECI header or observation time. No conditions decoded; review the original.'],
      unknown: [source],
    }];
  }
  const [, type, correction, station, stamp, body = ''] = header;
  const tokens = body.split(/\s+/).filter(Boolean);
  const lines = [
    `${type === 'SPECI' ? 'Special' : 'Routine'} observation for station ${station}, observed on ${time(stamp, true)} (${stamp}Z). This is not a forecast.`,
    'Station scope only: no location lookup, GPS applicability, currency check or month/year inference. Cloud heights are above the aerodrome, not your current ground.',
  ];
  if (correction) lines.push('COR: corrected report; this does not establish that it is the latest observation.');
  while (tokens[0] === 'AUTO' || tokens[0] === 'COR') {
    const qualifier = tokens.shift();
    lines.push(qualifier === 'AUTO'
      ? 'AUTO: automated observation; this does not imply human verification or complete detection of all weather.'
      : 'COR: corrected report; this does not establish that it is the latest observation.');
  }
  const blocks: MetBlock[] = [];
  const unknown: string[] = [];
  const splitAt = tokens.findIndex(token => /^(RMK|NOSIG|BECMG|TEMPO|INTER|FM\d{4,6}|PROB\d{2})$/.test(token));
  const observed = splitAt < 0 ? tokens : tokens.slice(0, splitAt);
  if (observed.includes('NIL')) {
    lines.push('NIL: observation unavailable. No weather conditions can be inferred.');
    unknown.push(...observed.filter(token => token !== 'NIL'));
  } else {
    if (!observed.length) lines.push('No observation condition groups supplied; missing conditions are not filled in.');
    for (let index = 0; index < observed.length;) {
      const decoded = observationGroup(observed, index, common);
      if (decoded) {
        lines.push(decoded.text);
        index += decoded.consumed;
      } else {
        unknown.push(observed[index]);
        index++;
      }
    }
  }
  blocks.push({ title: `${type} · ${station} · observation`, source, lines, unknown });
  if (splitAt >= 0) {
    const tail = tokens.slice(splitAt);
    const remarksAt = tail.indexOf('RMK');
    const trend = remarksAt < 0 ? tail : tail.slice(0, remarksAt);
    if (trend.length) blocks.push({
      title: `${type} · ${station} · trend forecast (not observed)`, source: trend.join(' '),
      lines: trend.length === 1 && trend[0] === 'NOSIG'
        ? ['NOSIG: no significant change forecast over the trend period; not a guarantee of unchanged conditions or safe flight. No absolute validity dates are inferred.']
        : ['Trend forecast retained as written, not decoded or merged with observed conditions. Trend times and qualifiers remain in the source.'],
      unknown: trend.length === 1 && trend[0] === 'NOSIG' ? [] : trend,
    });
    if (remarksAt >= 0) {
      const remarks = tail.slice(remarksAt);
      const remarkLines = ['Remarks retained as written; numeric, recent-weather and other remark groups are not interpreted as current conditions.'];
      const remarkUnknown: string[] = [];
      for (let index = 0; index < remarks.length;) {
        const decoded = visibilityRemark(remarks, index);
        if (decoded) {
          remarkLines.push(decoded.text);
          index += decoded.consumed;
        } else {
          remarkUnknown.push(remarks[index]);
          index++;
        }
      }
      blocks.push({
        title: `${type} · ${station} · remarks (RMK)`, source: remarks.join(' '),
        lines: remarkLines,
        unknown: remarkUnknown,
      });
    }
  }
  return blocks;
}
