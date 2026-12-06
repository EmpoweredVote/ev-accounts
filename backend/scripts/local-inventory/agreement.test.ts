import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixture } from './fixture.js';
import type { InventoryItem } from './schema.js';
import type { Draw } from './sample.js';
import { agreement, renderAgreement, runAgreement, type HiddenRuling, type Resolution, type SecondTags } from './agreement.js';

const ruling = (id: string): Resolution => ({ id, ruling: 'first-reader-stands', ruled_by: 'the owner', date: '2026-11-24' });
const hruling = (id: string, r: 'on-topic' | 'not-on-topic'): HiddenRuling => ({ id, ruling: r, ruled_by: 'the owner', date: '2026-11-24' });
/** A disagreements.md that records every id given. */
const md = (ids: string[]) => `# Disagreements\n\n${ids.map((id) => `### ${id}\n\nFirst reader / second reader — first reader stands.\n`).join('\n')}`;

function item(id: string, over: Partial<InventoryItem>): InventoryItem {
  return { ...fixture().items[0], id, ...over };
}

interface Scenario {
  noneTotal?: number; // none own-vote items, then consent items, in the ratio 40:20
  noneAgree?: number;
  topicTotal?: number;
  topicAgree?: number;
  kindDisagree?: number;
}

/** Builds items, a draw, and the two passes. Pass 1 holds the none strata; pass 2 holds on-topic records. */
function build(s: Scenario = {}) {
  const noneTotal = s.noneTotal ?? 60;
  const noneAgree = s.noneAgree ?? noneTotal;
  const topicTotal = s.topicTotal ?? 40;
  const topicAgree = s.topicAgree ?? topicTotal;
  const kindDisagree = s.kindDisagree ?? 0;
  const items: InventoryItem[] = [];
  const pass1: SecondTags = {};
  const pass2: SecondTags = {};
  const none_own_vote: string[] = [];
  const consent: string[] = [];
  const on_topic: string[] = [];
  for (let i = 0; i < noneTotal; i++) {
    const isConsent = i >= Math.round((noneTotal * 2) / 3);
    const id = `n${i}`;
    items.push(item(id, { topic_key: 'none', record_type: isConsent ? 'CONSENT' : 'ACTION_ITEM_NAMED', status: isConsent ? 'lead' : 'record' }));
    (isConsent ? consent : none_own_vote).push(id);
    pass1[id] = { subject: 's', topic_key: i < noneAgree ? 'none' : 'residential-zoning' };
  }
  for (let i = 0; i < topicTotal; i++) {
    const id = `t${i}`;
    items.push(item(id, { topic_key: 'residential-zoning', status: 'record', item_kind: 'policy' }));
    on_topic.push(id);
    pass1[id] = { subject: 's', topic_key: 'residential-zoning' };
    const agrees = i < topicAgree;
    pass2[id] = {
      subject: 's',
      topic_key: agrees ? 'residential-zoning' : 'taxes',
      item_kind: agrees && i < kindDisagree ? 'project' : 'policy',
    };
  }
  const draw: Draw = {
    prereg_sha256: 'x',
    second_reader: { on_topic, none_own_vote, consent },
    pass2_records: [...on_topic],
    hidden: [],
    hand_read: { seeded: 'a', most_no: 'b' },
  };
  return { items, draw, pass1, pass2 };
}

const fig = (r: ReturnType<typeof agreement>, name: string) => r.figures.find((f) => f.name === name)!;

describe('agreement', () => {
  it('none_kept: 57 of 60 passes at 0.95', () => {
    const b = build({ noneAgree: 57 });
    const r = agreement(b.items, b.draw, b.pass1, b.pass2);
    expect(fig(r, 'none_kept')).toMatchObject({ agree: 57, of: 60, rate: 0.95, mark: 0.95, verdict: 'pass' });
    expect(r.disagreements.filter((d) => d.figure === 'none_kept')).toHaveLength(3);
  });

  it('none_kept: 56 of 60 fails', () => {
    const b = build({ noneAgree: 56 });
    const r = agreement(b.items, b.draw, b.pass1, b.pass2);
    expect(fig(r, 'none_kept').verdict).toBe('fail');
    expect(r.ok).toBe(false);
  });

  it('none_kept counts only items the first reader tagged none', () => {
    const b = build();
    b.items.find((i) => i.id === 'n0')!.topic_key = 'taxes';
    const r = agreement(b.items, b.draw, b.pass1, b.pass2);
    expect(fig(r, 'none_kept').of).toBe(59);
  });

  it('same_topic: 36 of 40 passes, 35 of 40 fails', () => {
    let b = build({ topicAgree: 36 });
    let r = agreement(b.items, b.draw, b.pass1, b.pass2);
    expect(fig(r, 'same_topic')).toMatchObject({ agree: 36, of: 40, verdict: 'pass', mark: 0.9 });
    b = build({ topicAgree: 35 });
    r = agreement(b.items, b.draw, b.pass1, b.pass2);
    expect(fig(r, 'same_topic').verdict).toBe('fail');
    expect(r.ok).toBe(false);
  });

  it('same_topic and same_kind count over the pass2_records draw, not the pass-1 on-topic draw (owner decision 2026-11-25)', () => {
    const b = build();
    // pass 2 read 60 other records; the 40 pass-1 on-topic items are not in pass 2 at all.
    for (const id of b.draw.second_reader.on_topic) delete b.pass2[id];
    b.draw.pass2_records = [];
    for (let i = 0; i < 60; i++) {
      const id = `u${i}`;
      b.items.push(item(id, { topic_key: 'residential-zoning', status: 'record', item_kind: 'policy' }));
      b.draw.pass2_records.push(id);
      b.pass2[id] = { subject: 's', topic_key: i < 54 ? 'residential-zoning' : 'taxes', item_kind: i === 0 ? 'project' : 'policy' };
    }
    const r = agreement(b.items, b.draw, b.pass1, b.pass2);
    expect(fig(r, 'same_topic')).toMatchObject({ agree: 54, of: 60, verdict: 'pass' });
    expect(fig(r, 'same_kind')).toMatchObject({ agree: 53, of: 54, verdict: 'pass' });
    expect(r.reported.pass1_on_topic.of).toBe(40);
    // 53 of 60 fails the same mark.
    b.pass2['u53'].topic_key = 'taxes';
    expect(fig(agreement(b.items, b.draw, b.pass1, b.pass2), 'same_topic')).toMatchObject({ agree: 53, of: 60, verdict: 'fail' });
  });
  it('a pass2_records id missing from the pass-2 file throws, naming it', () => {
    const b = build();
    delete b.pass2['t3'];
    expect(() => agreement(b.items, b.draw, b.pass1, b.pass2)).toThrow(/t3.*pass 2/);
  });

  it('same_kind: 17 items with 1 disagreement is small and not ok until ruled', () => {
    const b = build({ topicTotal: 17, kindDisagree: 1 });
    const r = agreement(b.items, b.draw, b.pass1, b.pass2);
    expect(fig(r, 'same_kind')).toMatchObject({ agree: 16, of: 17, verdict: 'small — rule each disagreement' });
    expect(r.ok).toBe(false);
    const ruled = agreement(b.items, b.draw, b.pass1, b.pass2, { resolved: [ruling('t0')], disagreementsMd: md(['t0']) });
    expect(ruled.ok).toBe(true);
  });

  it('same_kind: a missing item_kind on the second reader side is a disagreement', () => {
    const b = build({ topicTotal: 25 });
    delete b.pass2['t3'].item_kind;
    const r = agreement(b.items, b.draw, b.pass1, b.pass2);
    expect(fig(r, 'same_kind')).toMatchObject({ agree: 24, of: 25, verdict: 'pass' });
    expect(r.disagreements.find((d) => d.figure === 'same_kind')?.id).toBe('t3');
  });

  it('same_kind only looks at items where the topics agreed', () => {
    const b = build({ topicAgree: 30 });
    const r = agreement(b.items, b.draw, b.pass1, b.pass2);
    expect(fig(r, 'same_kind').of).toBe(30);
  });

  it('empty none strata: none_kept is not measured and ok is false', () => {
    const b = build({ noneTotal: 0 });
    const r = agreement(b.items, b.draw, b.pass1, b.pass2);
    expect(fig(r, 'none_kept')).toMatchObject({ of: 0, rate: null, verdict: 'not measured' });
    expect(r.ok).toBe(false);
  });

  it('all clean gives ok true', () => {
    const b = build();
    expect(agreement(b.items, b.draw, b.pass1, b.pass2).ok).toBe(true);
  });

  it('a missing id throws with the id (pass 2, then pass 1)', () => {
    let b = build();
    delete b.pass2['t5'];
    expect(() => agreement(b.items, b.draw, b.pass1, b.pass2)).toThrow(/t5/);
    b = build();
    delete b.pass1['n7'];
    expect(() => agreement(b.items, b.draw, b.pass1, b.pass2)).toThrow(/n7/);
  });

  it('reports pass 1 on-topic agreement, hidden calls and hidden missing', () => {
    const b = build();
    b.pass1['t0'].topic_key = 'taxes';
    b.draw.hidden = ['h0', 'h1', 'h2'];
    for (const id of b.draw.hidden) b.items.push(item(id, { topic_key: 'none' }));
    b.pass2['h0'] = { subject: 's', topic_key: 'none' };
    b.pass2['h1'] = { subject: 's', topic_key: 'taxes' };
    const r = agreement(b.items, b.draw, b.pass1, b.pass2);
    expect(r.reported.pass1_on_topic).toMatchObject({ agree: 39, of: 40, verdict: 'reported only' });
    expect(r.reported.hidden_called_on_topic).toEqual(['h1']);
    expect(r.reported.hidden_missing).toEqual(['h2']);
    // A hidden item pass 2 never read, and an unruled on-topic call on one, each block G8.
    expect(r.ok).toBe(false);
  });

  it('exact integer comparison at the mark', () => {
    // 19 of 20 = 0.95 exactly: must pass although 19/20 in floats is near 0.95.
    const b = build({ noneTotal: 20, noneAgree: 19 });
    expect(fig(agreement(b.items, b.draw, b.pass1, b.pass2), 'none_kept').verdict).toBe('pass');
  });

  it('rendered markdown has three rows and no blended total', () => {
    const b = build({ noneAgree: 56 });
    const md = renderAgreement(agreement(b.items, b.draw, b.pass1, b.pass2));
    expect(md).toMatch(/none_kept.*56 of 60/);
    expect(md).toMatch(/same_topic.*40 of 40/);
    expect(md).toMatch(/same_kind.*40 of 40/);
    expect(md.split('\n').some((l) => /overall|blended|total agreement/i.test(l))).toBe(false);
    expect(md).toMatch(/n\d+/); // the disagreement list names ids
  });
});

describe('agreement input checks', () => {
  it('throws naming every drawn id that is absent from the first reader set', () => {
    const b = build();
    b.draw.hidden = ['hx'];
    const missing = ['n1', 't2', 'hx'];
    const items = b.items.filter((i) => i.id !== 'n1' && i.id !== 't2');
    b.draw.second_reader.consent.push('cx');
    let msg = '';
    try {
      agreement(items, b.draw, b.pass1, b.pass2);
    } catch (e) {
      msg = (e as Error).message;
    }
    for (const id of [...missing, 'cx']) expect(msg).toContain(id);
  });

  it('resolved cannot rescue a fail on a stratum of 20 or more', () => {
    const b = build({ topicAgree: 30 });
    const dis = agreement(b.items, b.draw, b.pass1, b.pass2).disagreements.map((d) => d.id);
    const r = agreement(b.items, b.draw, b.pass1, b.pass2, { resolved: dis.map(ruling), disagreementsMd: md(dis) });
    expect(fig(r, 'same_topic').verdict).toBe('fail');
    expect(r.ok).toBe(false);
  });

  it('a stray id in resolved fails G8 with a named reason and rescues nothing', () => {
    const b = build({ topicTotal: 17, kindDisagree: 1 });
    const r = agreement(b.items, b.draw, b.pass1, b.pass2, { resolved: [ruling('t5'), ruling('nope')], disagreementsMd: md(['t0', 't5', 'nope']) });
    expect(r.ok).toBe(false);
    expect(r.problems.join(' ')).toMatch(/nope.*not a current disagreement/);
    expect(r.problems.join(' ')).toMatch(/t5.*not a current disagreement/);
  });

  it('runAgreement exits 1 naming a malformed first-reader file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'agr-bad-'));
    const bad = join(dir, 'badfull.json');
    writeFileSync(bad, JSON.stringify({ items: [] }));
    const b = build();
    const w = (n: string, v: unknown) => {
      const p = join(dir, n);
      writeFileSync(p, JSON.stringify(v));
      return p;
    };
    const errs: string[] = [];
    const orig = console.error;
    console.error = (m: string) => errs.push(String(m));
    try {
      const rc = runAgreement({ first: [bad], draw: w('d.json', b.draw), pass1: w('p1.json', b.pass1), pass2: w('p2.json', b.pass2), out: join(dir, 'o.md') });
      expect(rc).toBe(1);
    } finally {
      console.error = orig;
    }
    expect(errs.join('\n')).toContain('badfull.json');
  });

  it('runAgreement exits 1 naming the missing pass2_records of an old-shape draw', () => {
    const dir = mkdtempSync(join(tmpdir(), 'agr-old-'));
    const b = build();
    const w = (n: string, v: unknown) => {
      const p = join(dir, n);
      writeFileSync(p, JSON.stringify(v));
      return p;
    };
    const f = { ...fixture(), items: b.items };
    const { pass2_records: _gone, ...oldDraw } = b.draw;
    const errs: string[] = [];
    const orig = console.error;
    console.error = (m: string) => errs.push(String(m));
    try {
      expect(runAgreement({ first: [w('full.json', f)], draw: w('d.json', oldDraw), pass1: w('p1.json', b.pass1), pass2: w('p2.json', b.pass2), out: join(dir, 'o.md') })).toBe(1);
    } finally {
      console.error = orig;
    }
    expect(errs.join('\n')).toMatch(/pass2_records is missing/);
  });
});

describe('runAgreement', () => {
  it('returns 0 on pass and 1 on fail, writing the markdown', () => {
    const dir = mkdtempSync(join(tmpdir(), 'agr-'));
    const write = (n: string, v: unknown) => {
      const p = join(dir, n);
      writeFileSync(p, JSON.stringify(v));
      return p;
    };
    for (const [agreeCount, code] of [[60, 0], [50, 1]] as const) {
      const b = build({ noneAgree: agreeCount });
      const full = { ...fixture(), items: b.items };
      const out = join(dir, `out${code}.md`);
      const rc = runAgreement({
        first: [write(`full${code}.json`, full)],
        draw: write(`draw${code}.json`, b.draw),
        pass1: write(`p1${code}.json`, b.pass1),
        pass2: write(`p2${code}.json`, b.pass2),
        out,
      });
      expect(rc).toBe(code);
      expect(readFileSync(out, 'utf8')).toMatch(/none_kept/);
    }
  });
});

describe('resolved.json is a record of the owner\'s rulings, not a switch', () => {
  const small = () => build({ topicTotal: 17, kindDisagree: 1 });
  it('a ruled small-group disagreement passes only when disagreements.md records it', () => {
    const b = small();
    expect(agreement(b.items, b.draw, b.pass1, b.pass2, { resolved: [ruling('t0')] }).ok).toBe(false);
    const noMd = agreement(b.items, b.draw, b.pass1, b.pass2, { resolved: [ruling('t0')] });
    expect(noMd.problems.join(' ')).toMatch(/disagreements\.md is required/);
    const notListed = agreement(b.items, b.draw, b.pass1, b.pass2, { resolved: [ruling('t0')], disagreementsMd: md(['t9']) });
    expect(notListed.ok).toBe(false);
    expect(notListed.problems.join(' ')).toMatch(/t0.*not recorded in disagreements\.md/);
    expect(agreement(b.items, b.draw, b.pass1, b.pass2, { resolved: [ruling('t0')], disagreementsMd: md(['t0']) }).ok).toBe(true);
  });
  it('an entry with an empty ruled_by or date fails with a named reason', () => {
    const b = small();
    for (const bad of [{ ...ruling('t0'), ruled_by: ' ' }, { ...ruling('t0'), date: '' }]) {
      const r = agreement(b.items, b.draw, b.pass1, b.pass2, { resolved: [bad], disagreementsMd: md(['t0']) });
      expect(r.ok).toBe(false);
      expect(r.problems.join(' ')).toMatch(/t0.*(ruled_by|date)/);
    }
  });
  it('disagreements.md is required whenever there is any disagreement, even on a passing figure', () => {
    const b = build({ noneAgree: 57 });
    const r = agreement(b.items, b.draw, b.pass1, b.pass2);
    expect(fig(r, 'none_kept').verdict).toBe('pass');
    expect(r.ok).toBe(false);
    const ids = r.disagreements.map((d) => d.id);
    expect(agreement(b.items, b.draw, b.pass1, b.pass2, { disagreementsMd: md(ids) }).ok).toBe(true);
  });
  it('no disagreements needs no disagreements.md', () => {
    const b = build();
    expect(agreement(b.items, b.draw, b.pass1, b.pass2).ok).toBe(true);
  });
});

describe('pass 2 must really read the hidden items, and TEXT NOT READ is never agreement', () => {
  const withHidden = () => {
    const b = build();
    b.draw.hidden = ['h0', 'h1'];
    for (const id of b.draw.hidden) b.items.push(item(id, { topic_key: 'none' }));
    b.pass2['h0'] = { subject: 's', topic_key: 'none' };
    b.pass2['h1'] = { subject: 's', topic_key: 'none' };
    return b;
  };
  it('all hidden items read and kept none: ok', () => {
    const b = withHidden();
    expect(agreement(b.items, b.draw, b.pass1, b.pass2).ok).toBe(true);
  });
  it('a hidden item missing from pass 2 blocks G8, naming it', () => {
    const b = withHidden();
    delete b.pass2['h1'];
    const r = agreement(b.items, b.draw, b.pass1, b.pass2);
    expect(r.ok).toBe(false);
    expect(r.problems.join(' ')).toMatch(/h1/);
  });
  it('a pass-2 row marked TEXT NOT READ is missing, not agreement (on-topic record and hidden item)', () => {
    let b = withHidden();
    b.pass2['t3'] = { subject: 'TEXT NOT READ: file empty', topic_key: 'residential-zoning', item_kind: 'policy' };
    let r = agreement(b.items, b.draw, b.pass1, b.pass2);
    expect(r.ok).toBe(false);
    expect(fig(r, 'same_topic').agree).toBe(39);
    expect(r.reported.not_read).toEqual(['t3']);
    b = withHidden();
    b.pass2['h0'] = { subject: 'TEXT NOT READ: missing', topic_key: 'none' };
    r = agreement(b.items, b.draw, b.pass1, b.pass2);
    expect(r.ok).toBe(false);
    expect(r.reported.not_read).toEqual(['h0']);
  });
  it('a hidden item pass 2 calls on a topic blocks until the owner rules it in hidden-rulings.json', () => {
    const b = withHidden();
    b.pass2['h1'] = { subject: 's', topic_key: 'taxes', item_kind: 'policy' };
    const r = agreement(b.items, b.draw, b.pass1, b.pass2, { disagreementsMd: md(['h1']) });
    expect(r.ok).toBe(false);
    expect(r.disagreements.find((d) => d.id === 'h1')?.figure).toBe('hidden');
    const hiddenOn = [{ item_id: 'h0', on_topic: false }, { item_id: 'h1', on_topic: true }];
    // Fix wave 2, minor 4: the runner setting on_topic in hidden.json is no longer a ruling.
    const runnerOnly = agreement(b.items, b.draw, b.pass1, b.pass2, { disagreementsMd: md(['h1']), hidden: hiddenOn });
    expect(runnerOnly.ok).toBe(false);
    expect(runnerOnly.problems.join(' ')).toMatch(/not yet ruled.*h1/);
    // Upheld by the owner: needs hidden.json on_topic true as well.
    const upheld = agreement(b.items, b.draw, b.pass1, b.pass2, { disagreementsMd: md(['h1']), hidden: hiddenOn, hiddenRulings: [hruling('h1', 'on-topic')] });
    expect(upheld.ok).toBe(true);
    const upheldNotSet = agreement(b.items, b.draw, b.pass1, b.pass2, { disagreementsMd: md(['h1']), hiddenRulings: [hruling('h1', 'on-topic')] });
    expect(upheldNotSet.ok).toBe(false);
    expect(upheldNotSet.problems.join(' ')).toMatch(/hidden-rulings\.json h1.*on_topic: true/);
    // Not upheld: the owner's ruling, in hidden-rulings.json, never resolved.json.
    const stands = agreement(b.items, b.draw, b.pass1, b.pass2, { disagreementsMd: md(['h1']), hiddenRulings: [hruling('h1', 'not-on-topic')] });
    expect(stands.ok).toBe(true);
    const viaResolved = agreement(b.items, b.draw, b.pass1, b.pass2, { disagreementsMd: md(['h1']), resolved: [ruling('h1')] });
    expect(viaResolved.ok).toBe(false);
    expect(viaResolved.problems.join(' ')).toMatch(/resolved\.json h1.*hidden-rulings\.json/);
    // A ruling with no ruler or no date settles nothing.
    for (const bad of [{ ...hruling('h1', 'not-on-topic'), ruled_by: ' ' }, { ...hruling('h1', 'not-on-topic'), date: '' }]) {
      const x = agreement(b.items, b.draw, b.pass1, b.pass2, { disagreementsMd: md(['h1']), hiddenRulings: [bad] });
      expect(x.ok).toBe(false);
      expect(x.problems.join(' ')).toMatch(/hidden-rulings\.json h1: (ruled_by|date)/);
    }
  });
  // Fix wave 2, minor 3: each disagreement has its own "### <id>" heading with a line under it.
  it('disagreements.md: an id only mentioned in passing, or a heading with nothing under it, fails', () => {
    const b = withHidden();
    b.pass2['h1'] = { subject: 's', topic_key: 'taxes', item_kind: 'policy' };
    const opts = { hidden: [{ item_id: 'h0', on_topic: false }, { item_id: 'h1', on_topic: false }], hiddenRulings: [hruling('h1', 'not-on-topic')] };
    const passing = agreement(b.items, b.draw, b.pass1, b.pass2, { ...opts, disagreementsMd: '# D\n\nThe owner looked at h1 and the first reader stands.\n' });
    expect(passing.ok).toBe(false);
    expect(passing.problems.join(' ')).toMatch(/h1: not recorded in disagreements\.md under its own "### h1" heading/);
    const empty = agreement(b.items, b.draw, b.pass1, b.pass2, { ...opts, disagreementsMd: '# D\n\n### h1\n\n### other\nx\n' });
    expect(empty.ok).toBe(false);
    expect(agreement(b.items, b.draw, b.pass1, b.pass2, { ...opts, disagreementsMd: md(['h1']) }).ok).toBe(true);
  });
});
