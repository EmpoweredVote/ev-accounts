/**
 * topicPrepSkill.test.ts — structural checks on the season-topic-prep skill folder.
 *
 * The skill is Markdown, so nothing compiles it. These checks catch the drift that would make a run
 * stall or go wrong: a purpose that is no longer the first thing a session reads (spec §1), a link to
 * a companion file that was renamed, an `npm run` name that no longer exists, Monday ids that do not
 * parse, a Stage 4 SQL template that lost a placeholder or the guidance step, and the equity R1 reading
 * drifting out of the topic-scoped section of the rulebook. Filesystem reads only.
 */
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BLANK_CLASSES } from './seatRate.js';
import { CLI_FLAGS, documentedFlags, subcommandOf } from '../local-inventory/cliFlags.js';

const backendDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const skillDir = resolve(backendDir, '..', '.claude', 'skills', 'season-topic-prep');
const read = (rel: string) => readFileSync(join(skillDir, rel), 'utf8');

describe('season-topic-prep SKILL.md', () => {
  it('has name season-topic-prep and a description', () => {
    const md = read('SKILL.md');
    const fm = md.match(/^---\n([\s\S]*?)\n---/);
    expect(fm).not.toBeNull();
    expect(fm![1]).toMatch(/^name: season-topic-prep$/m);
    const desc = fm![1].match(/^description: (.+)$/m);
    expect(desc).not.toBeNull();
    expect(desc![1].length).toBeGreaterThan(40);
  });

  it('opens with the purpose', () => {
    const md = read('SKILL.md');
    const sections = md.split(/^## /m).slice(1);
    expect(sections.length).toBeGreaterThan(0);
    const first = sections[0];
    expect(first.split('\n')[0].trim()).toBe('Purpose');
    expect(first).toMatch(/seat/);
  });

  it('every file SKILL.md links to exists', () => {
    const md = read('SKILL.md');
    const links = [...md.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]).filter((l) => !/^(https?:|mailto:|#)/.test(l));
    expect(links.length).toBeGreaterThan(0);
    for (const l of links) {
      const p = resolve(skillDir, l.split('#')[0]);
      expect(existsSync(p), `missing link target ${l}`).toBe(true);
    }
  });

  it('every npm script SKILL.md names exists in backend/package.json', () => {
    const md = read('SKILL.md');
    const scripts = JSON.parse(readFileSync(join(backendDir, 'package.json'), 'utf8')).scripts as Record<string, string>;
    const names = [...new Set([...md.matchAll(/npm run ([a-z0-9:-]+)/g)].map((m) => m[1]))];
    expect(names.length).toBeGreaterThan(0);
    for (const n of names) expect(scripts[n], `npm script ${n}`).toBeDefined();
  });
});

describe('season-topic-prep Stage 5', () => {
  it('SKILL.md links STAGE5.md and names Stage 5 in its triggers', () => {
    const md = read('SKILL.md');
    expect(md).toMatch(/\]\(STAGE5\.md\)/);
    expect(md.match(/^description: (.+)$/m)![1]).toMatch(/Stage 5/);
  });

  it('STAGE5.md names every Stage 5 command and the ruled early-check bar', () => {
    const md = read('STAGE5.md');
    for (const n of ['topic:stage5-roster', 'topic:stage5-prefill', 'topic:stage5-find', 'topic:stage5-report']) expect(md).toContain(`npm run ${n}`);
    expect(md).toMatch(/1 in 5/);
    expect(md).toMatch(/1 in 10/);
  });
});

// 2026-12-29: the storage rules stood only in SOURCE-STORE.md, which no page of a new topic's path named. S3 research filled the disk.
describe('a new topic is led to the storage rules', () => {
  const closing = () => read('STAGE5.md').split(/^## /m).find((x) => x.startsWith('Closing a topic')) ?? '';

  it('SKILL.md says how bill sessions are read, and links the closing steps', () => {
    const md = read('SKILL.md');
    expect(md).toContain('packed');
    expect(md).toContain('bill_sessions');
    expect(md).toContain('Closing a topic');
  });
  it('the set-up checklist links the sessions and puts the closing steps in the NEXT file', () => {
    const md = read('STAGE5-NEW-TOPIC.md');
    expect(md).toContain('legiscan/ds');
    expect(md).toContain('Closing a topic');
    expect(md).toContain('NEXT.md');
  });
  it('STAGE5.md gives the closing commands in the order that is safe', () => {
    const md = closing();
    const at = ['check-explained.ts', 'no-result.ts', 'page -- check', 'page -- verify', 'page -- tidy --go', 'research_copies.py save', 'research-copies.tsv', 'research_copies.py free'].map((x) => md.indexOf(x));
    expect(at.every((x) => x >= 0), JSON.stringify(at)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
});

describe('season-topic-prep companion files', () => {
  const files = ['SKILL.md', 'STAGE4-RECIPE.md', 'SOURCE-STORE.md', 'ADVERSARIAL-CHECK.md', 'RULINGS.md',
    'templates/drafter-prompt.md', 'templates/BRIEF-census-local.md', 'templates/BRIEF-census-state.md', 'templates/BRIEF-stage1.md',
    'STAGE5.md', 'templates/BRIEF-stage5-find.md', 'templates/stage5-coder-prompt.md', 'templates/stage5-theme-prompt.md',
    'reference/settings-and-commands.md', 'reference/stage0a-audit.md', 'reference/source-path.md', 'reference/stage0-census.md',
    'reference/stage1-2-test-set-and-drafts.md', 'reference/stage3-seatability.md', 'reference/monday-and-tracker.md'];

  it('every npm script any of them names exists, and every link resolves', () => {
    const scripts = JSON.parse(readFileSync(join(backendDir, 'package.json'), 'utf8')).scripts as Record<string, string>;
    for (const f of files) {
      const md = read(f);
      for (const m of md.matchAll(/npm run ([a-z0-9:-]+)/g)) expect(scripts[m[1]], `${f}: npm script ${m[1]}`).toBeDefined();
      const base = dirname(join(skillDir, f));
      for (const m of md.matchAll(/\]\(([^)\s]+)\)/g)) {
        if (/^(https?:|mailto:|#)/.test(m[1])) continue;
        expect(existsSync(resolve(base, m[1].split('#')[0])), `${f}: missing link target ${m[1]}`).toBe(true);
      }
    }
  });

  it('SKILL.md lists exactly the blank classes topic:seat-rate accepts', () => {
    const md = read('SKILL.md');
    const line = md.split('\n').find((l) => l.includes('`blank_class` is'));
    expect(line, 'the rows.tsv columns paragraph').toBeDefined();
    const para = md.slice(md.indexOf(line!), md.indexOf(line!) + 300);
    for (const c of BLANK_CLASSES) expect(para, c).toContain(`\`${c}\``);
  });

  it('the Stage 4 recipe re-audits carried seats and the facts template counts voter answer rows', () => {
    expect(read('STAGE4-RECIPE.md')).toMatch(/reaudit\/carry\.json/);
    expect(read('templates/stage4-facts.sql')).toMatch(/voter_answer_rows[\s\S]*inform\.compass_responses/);
    expect(read('templates/stage4-revision.sql')).toContain('as answer rows: {{EXPECTED_DISPOSITIONS}}');
  });
});

describe('season-topic-prep config.json', () => {
  it('parses and has boardId 18417210762 and groupId group_mm46qn8m, with three status labels', () => {
    const c = JSON.parse(read('config.json'));
    expect(c.monday.boardId).toBe('18417210762');
    expect(c.monday.groupId).toBe('group_mm46qn8m');
    for (const k of ['working', 'stuck', 'done']) {
      expect(typeof c.monday.statusLabels[k]).toBe('string');
      expect(c.monday.statusLabels[k].length).toBeGreaterThan(0);
    }
  });
});

describe('season-topic-prep stage4-revision.sql', () => {
  it('has every placeholder and sets guidance on the draft row', () => {
    const sql = read('templates/stage4-revision.sql');
    const placeholders = [
      'SLOT', 'TOPIC_KEY', 'TOPIC_ID', 'REV_PREV_ID', 'TITLE', 'SHORT_TITLE', 'QUESTION', 'GUIDANCE',
      'RUNG_1', 'RUNG_2', 'RUNG_3', 'RUNG_4', 'RUNG_5', 'RUNG_MAP', 'RATIONALE', 'PUBLIC_NOTE', 'REVIEW_REF',
      'S2_COUNT', 'S3_COUNT', 'OPEN_PIN_ID',
    ];
    for (const p of placeholders) expect(sql, `{{${p}}}`).toContain(`{{${p}}}`);
    expect(sql).toContain('UPDATE inform.compass_topic_revisions SET guidance');
  });

  it('checks the open-season pin against {{OPEN_PIN_ID}}, not the current revision', () => {
    // A clarifying revision published after the open season locked its pins makes the current
    // revision differ from the open-season pin (gun-policy CA_0338, 2026-10-30).
    const sql = read('templates/stage4-revision.sql');
    expect(sql).not.toMatch(/v_pin IS DISTINCT FROM v_prev/);
    expect(sql).toMatch(/v_pin IS DISTINCT FROM v_openPin/);
    expect(sql).toMatch(/season_id = '\{\{SEASON_OPEN_ID\}\}'[\s\S]*topic_revision_id = '\{\{OPEN_PIN_ID\}\}'/);
    expect(read('STAGE4-RECIPE.md')).toContain('{{OPEN_PIN_ID}}');
  });

  it('sets guidance before approving (guidance is not a propose parameter)', () => {
    const sql = read('templates/stage4-revision.sql');
    const update = sql.indexOf('UPDATE inform.compass_topic_revisions SET guidance');
    const approve = sql.indexOf('PERFORM inform.admin_approve_topic_revision');
    expect(update).toBeGreaterThan(-1);
    expect(approve).toBeGreaterThan(-1);
    expect(update).toBeLessThan(approve);
  });
});

describe('season-topic-prep RULINGS.md', () => {
  it('lists equity R1 under topic-scoped readings', () => {
    const md = read('RULINGS.md');
    const sec = md.split(/^## /m).find((s) => /^topic-scoped readings/i.test(s));
    expect(sec, 'a "Topic-scoped readings" section').toBeDefined();
    expect(sec!).toMatch(/education-equity-programs/);
    expect(sec!).toMatch(/\bR1\b/);
  });
});

describe('season-topic-prep local commands match the CLIs they call', () => {
  // Every `npm run local:<name>` line in the Stage L documents is checked against the flag list the CLI's own
  // parser uses (local-inventory/cliFlags.ts): no flag the CLI does not accept, none it requires left out
  // (a required flag shown only inside [optional] brackets counts as left out).
  const docs = ['LOCAL.md', 'SKILL.md', 'reference/settings-and-commands.md', 'templates/BRIEF-inventory-local.md', 'templates/BRIEF-second-reader-local.md', 'templates/BRIEF-census-local.md'];
  const commands = docs.flatMap((f) => {
    const md = read(f).replace(/\\\n\s*/g, ' ');
    return [...md.matchAll(/npm run (local:[a-z0-9-]+) --prefix backend -- ([^`\n]*)/g)].map((m) => ({ f, cli: m[1], tail: m[2].replace(/\s*\|.*$/, '') }));
  });

  it('finds the commands it checks (a control: the extraction is not blind)', () => {
    const found = new Set(commands.map((c) => `${c.cli} ${subcommandOf(c.cli, c.tail.trim().split(/\s+/))}`));
    for (const [cli, subs] of Object.entries(CLI_FLAGS)) for (const sub of Object.keys(subs)) expect(found.has(`${cli} ${sub}`), `no documented "${cli} ${sub}" command was found`).toBe(true);
    expect(commands.length).toBeGreaterThan(15);
  });

  it('every documented flag is accepted and every required flag is shown', () => {
    const problems: string[] = [];
    for (const c of commands) {
      const subs = CLI_FLAGS[c.cli];
      if (!subs) { problems.push(`${c.f}: ${c.cli} has no entry in cliFlags.ts`); continue; }
      const words = c.tail.trim().split(/\s+/);
      const sub = subcommandOf(c.cli, words);
      if (sub === null) { problems.push(`${c.f}: ${c.cli} ${c.tail} names no subcommand`); continue; }
      const spec = subs[sub];
      const accepted = new Set([...spec.required, ...spec.optional, ...(spec.boolean ?? []), ...(sub.startsWith('--') ? [sub] : [])]);
      const { used, unbracketed } = documentedFlags(c.tail);
      for (const flag of used) if (!accepted.has(flag)) problems.push(`${c.f}: ${c.cli} ${sub} does not accept ${flag}`);
      for (const flag of spec.required) if (!unbracketed.includes(flag)) problems.push(`${c.f}: ${c.cli} ${sub} requires ${flag}, not shown`);
    }
    expect(problems).toEqual([]);
  });
});
