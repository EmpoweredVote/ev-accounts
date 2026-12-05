import { describe, it, expect } from 'vitest';
import { shown, markdownTable, SMALL_CELL, stateFromCountyFips, reachHtml, reachMarkdown } from './reachReport.js';

// Reach report (ev-cto decision 0043): figures that leave EV hide any count under 5, so a small town's row
// cannot point at one household. --internal shows exact counts for EV's own use.

describe('shown', () => {
  it('hides counts under 5 when shared, and keeps them internally', () => {
    expect(SMALL_CELL).toBe(5);
    expect(shown(4, false)).toBe('<5');
    expect(shown(1, false)).toBe('<5');
    expect(shown(5, false)).toBe('5');
    expect(shown(1234, false)).toBe('1,234');
    expect(shown(4, true)).toBe('4');
  });
  it('shows zero as zero', () => {
    expect(shown(0, false)).toBe('0');
  });
});

describe('markdownTable', () => {
  it('renders a header, a divider and one line per row', () => {
    expect(markdownTable(['State', 'Members'], [['IN', '<5'], ['OH', '12']])).toBe(
      '| State | Members |\n|---|---|\n| IN | <5 |\n| OH | 12 |',
    );
  });
  it('says so when there are no rows', () => {
    expect(markdownTable(['State'], [])).toBe('_No data yet._');
  });
});

describe('stateFromCountyFips', () => {
  it('reads the state from the first two digits', () => {
    expect(stateFromCountyFips('18105')).toBe('IN');
    expect(stateFromCountyFips('06037')).toBe('CA');
    expect(stateFromCountyFips('37021')).toBe('NC');
    expect(stateFromCountyFips('99001')).toBe('?');
  });
});

describe('team and test accounts warning', () => {
  const data = {
    members: [{ state: 'Indiana', county: 'Monroe County', members: 9, new_in_month: 2 }],
    visits: [],
    range: { first: null, last: null },
  };
  const opts = { internal: true, month: '2026-12' };
  // The member total includes EV's own team and test accounts. The warning sits next to the total, where a
  // reader takes the figure from, in both the email (HTML) and the script's Markdown.
  it('puts the warning beside the total in the email', () => {
    expect(reachHtml(data, opts)).toMatch(/Total members with a county: 9[^<]*includes EV team and test accounts/);
  });
  it('puts the warning beside the total in the Markdown', () => {
    expect(reachMarkdown(data, opts)).toMatch(/Total members with a county: 9.*includes EV team and test accounts/);
  });
});
