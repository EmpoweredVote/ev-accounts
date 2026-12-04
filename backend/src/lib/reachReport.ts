/**
 * Reach report helpers (ev-cto decision 0043). See scripts/reach-report.ts.
 *
 * 🔴 Figures that leave EV hide every count under 5 (SMALL_CELL): a small town's row in one month can point at one
 * household. Totals are left exact; a reader could subtract the shown rows from a total to recover a hidden one, so
 * share either the rows or the total for a small area, not both.
 */
export const SMALL_CELL = 5;

export function shown(n: number, internal: boolean): string {
  if (!internal && n > 0 && n < SMALL_CELL) return `<${SMALL_CELL}`;
  return n.toLocaleString('en-US');
}

export function markdownTable(header: string[], rows: string[][]): string {
  if (rows.length === 0) return '_No data yet._';
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
  return [line(header), `|${header.map(() => '---').join('|')}|`, ...rows.map(line)].join('\n');
}

const STATE_FIPS: Record<string, string> = {
  '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA', '08': 'CO', '09': 'CT', '10': 'DE', '11': 'DC', '12': 'FL',
  '13': 'GA', '15': 'HI', '16': 'ID', '17': 'IL', '18': 'IN', '19': 'IA', '20': 'KS', '21': 'KY', '22': 'LA', '23': 'ME',
  '24': 'MD', '25': 'MA', '26': 'MI', '27': 'MN', '28': 'MS', '29': 'MO', '30': 'MT', '31': 'NE', '32': 'NV', '33': 'NH',
  '34': 'NJ', '35': 'NM', '36': 'NY', '37': 'NC', '38': 'ND', '39': 'OH', '40': 'OK', '41': 'OR', '42': 'PA', '44': 'RI',
  '45': 'SC', '46': 'SD', '47': 'TN', '48': 'TX', '49': 'UT', '50': 'VT', '51': 'VA', '53': 'WA', '54': 'WV', '55': 'WI',
  '56': 'WY', '60': 'AS', '66': 'GU', '69': 'MP', '72': 'PR', '78': 'VI',
};

/** USPS state code from a 5-digit county FIPS code ('18105' → 'IN'); '?' when unknown. */
export function stateFromCountyFips(geoId: string): string {
  return STATE_FIPS[geoId.slice(0, 2)] ?? '?';
}
