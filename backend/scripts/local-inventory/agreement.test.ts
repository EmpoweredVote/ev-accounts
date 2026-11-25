import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixture } from './fixture.js';
import type { InventoryItem } from './schema.js';
import type { Draw } from './sample.js';
import { agreement, renderAgreement, runAgreement, type SecondTags } from './agreement.js';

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

  it('same_topic ignores drawn on-topic items that are leads', () => {
    const b = build();
    b.items.find((i) => i.id === 't0')!.status = 'lead';
    delete b.pass2['t0'];
    const r = agreement(b.items, b.draw, b.pass1, b.pass2);
    expect(fig(r, 'same_topic').of).toBe(39);
  });

  it('same_kind: 17 items with 1 disagreement is small and not ok until ruled', () => {
    const b = build({ topicTotal: 17, kindDisagree: 1 });
    const r = agreement(b.items, b.draw, b.pass1, b.pass2);
    expect(fig(r, 'same_kind')).toMatchObject({ agree: 16, of: 17, verdict: 'small — rule each disagreement' });
    expect(r.ok).toBe(false);
    const ruled = agreement(b.items, b.draw, b.pass1, b.pass2, ['t0']);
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
    expect(r.ok).toBe(true);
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
    const r = agreement(b.items, b.draw, b.pass1, b.pass2, dis);
    expect(fig(r, 'same_topic').verdict).toBe('fail');
    expect(r.ok).toBe(false);
  });

  it('a stray id in resolved changes nothing', () => {
    const b = build({ topicTotal: 17, kindDisagree: 1 });
    const r = agreement(b.items, b.draw, b.pass1, b.pass2, ['t5', 'nope']);
    expect(r.ok).toBe(false);
    expect(agreement(b.items, b.draw, b.pass1, b.pass2)).toEqual(r);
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
