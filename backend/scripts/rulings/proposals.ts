/**
 * Proposals: how a question for Chris becomes a precedent. Spec §6.5.
 *
 *   npm run rulings -- propose --id x --question "…" --kind coding --topic all --reading "A: …" --reading "B: …" \
 *     --recommend "…" --cost "…" --searched "…" --nearest "<id>:<why>" (or --nearest none) --names-people false \
 *     --names-instruments true|false
 *   npm run rulings -- answer <id> --accept|--refuse|--already <id> --by "Chris Andrews" --words "…" [--section s]
 *     [--roles drafter,coder --coder-line "…"] [--takes-effect-with <revision>]
 *   npm run rulings -- activate --revision <id>
 *   npm run rulings -- open
 *
 * A proposal lives at <localRoot>/proposals/<id>.md. An accepted proposal becomes a ruling file: in the repo root when
 * it names no person, otherwise in the local root. A proposal never seats anyone until its status is `active`.
 */
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { dump as yamlDump, JSON_SCHEMA, load as yamlLoad } from 'js-yaml';
import {
  bodyHash,
  defaultLocalRoot,
  flag,
  flagAll,
  ID_PATTERN,
  KINDS,
  loadStore,
  parseRuling,
  repoGitRoot,
  REPO_ROOT,
  ROLES,
  RULERS,
  validate,
  type Kind,
  type Role,
  type Ruler,
  type Ruling,
} from './store.js';

export type Roots = { repoRoot: string; localRoot: string };

export type ProposeArgs = {
  id: string;
  title?: string;
  question: string;
  kind: Kind;
  topic: string | 'all';
  quote?: string;
  readings: string[];
  recommend: string;
  cost: string;
  searched: string;
  nearest: { id: string; why: string }[] | 'none';
  namesPeople: boolean;
  /** True when the text names a bill, roll call or person: keeps the ruling off drafter pages (spec §6.1). */
  namesInstruments: boolean;
};

export type AnswerArgs = {
  decision: 'accept' | 'refuse' | 'already';
  alreadyId?: string;
  words: string;
  by: Ruler;
  section?: string;
  takesEffectWith?: string;
  date?: string;
  roles?: Role[];
  coderLine?: string;
};

const today = () => new Date().toISOString().slice(0, 10);
const need = (v: string | undefined, what: string) => {
  if (!v || !v.trim()) throw new Error(`${what} is required`);
};

function fileText(fm: Record<string, unknown>, body: string): string {
  return `---\n${yamlDump(fm, { lineWidth: -1, noRefs: true })}---\n${body.endsWith('\n') ? body : body + '\n'}`;
}

function splitFile(text: string, path: string): { fm: Record<string, unknown>; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) throw new Error(`${path}: no front matter`);
  return { fm: yamlLoad(m[1], { schema: JSON_SCHEMA }) as Record<string, unknown>, body: m[2] };
}

/** Refuse a file that would not pass validate() once it joined the store. Nothing is written by this function. */
function assertValid(text: string, path: string, root: 'repo' | 'local', roots: Roots, without?: string): void {
  const added = parseRuling(text, path, root);
  const { rulings, localPresent } = loadStore(roots);
  const others = rulings.filter((r) => r.path !== without && resolve(r.path) !== resolve(without ?? '\0'));
  const bad = validate([...others, added], { localPresent }).filter((p) => !p.warning && p.path === path);
  if (bad.length) throw new Error(`${path} would not validate: ${bad.map((b) => b.message).join('; ')}`);
}

/** What `one_person.py group` prints for the session to fill in; a proposal that still holds one is refused. */
export const PLACEHOLDER = '<SESSION WRITES';

export function propose(a: ProposeArgs, localRoot: string, repoRoot: string = join(repoGitRoot(), REPO_ROOT)): string {
  const near = Array.isArray(a.nearest) ? a.nearest.flatMap((n) => [n.id, n.why]) : [];
  for (const [k, v] of [['id', a.id], ['title', a.title], ['question', a.question], ['topic', a.topic], ['quote', a.quote],
    ...a.readings.map((r) => ['reading', r]), ['recommend', a.recommend], ['cost', a.cost], ['searched', a.searched], ...near.map((x) => ['nearest', x])] as [string, string | undefined][]) {
    if (v?.includes(PLACEHOLDER)) throw new Error(`${k} still holds a placeholder ("${v.slice(0, 60)}"): write it before proposing; nothing written`);
  }
  if (!ID_PATTERN.test(a.id)) throw new Error(`id "${a.id}" must match ${ID_PATTERN.source}`);
  if (!(KINDS as readonly string[]).includes(a.kind)) throw new Error(`kind "${a.kind}" is not one of ${KINDS.join(', ')}`);
  need(a.question, 'question');
  need(a.searched, 'searched (what was looked up before asking)');
  need(a.recommend, 'recommend');
  need(a.cost, 'cost');
  need(a.topic, 'topic');
  if (!a.readings?.length || a.readings.some((r) => !r.trim())) throw new Error('at least one reading is required');
  if (a.nearest !== 'none' && !(Array.isArray(a.nearest) && a.nearest.length)) {
    throw new Error('nearest must list at least one { id, why }, or be "none" (the only way to give none)');
  }
  if (typeof a.namesPeople !== 'boolean') throw new Error('namesPeople must be true or false');
  if (typeof a.namesInstruments !== 'boolean') throw new Error('namesInstruments must be true or false (does the text name a bill, roll call or person?)');
  const nearest = a.nearest === 'none' ? [] : a.nearest;
  for (const n of nearest) if (!n.id?.trim() || !n.why?.trim()) throw new Error('every nearest entry needs an id and a why');

  const path = join(localRoot, 'proposals', `${a.id}.md`);
  const roots = { repoRoot, localRoot };
  return writeNew(a, nearest, path, roots);
}

function writeNew(a: ProposeArgs, nearest: { id: string; why: string }[], path: string, roots: Roots): string {
  // Duplicate id across both roots (the repo root is only read, never written).
  const dupRoots = { repoRoot: existsSync(roots.repoRoot) ? roots.repoRoot : '\0', localRoot: roots.localRoot };
  if (loadStore(dupRoots).rulings.some((r) => r.id === a.id) || existsSync(path)) {
    throw new Error(`a ruling or proposal with id "${a.id}" already exists`);
  }
  const body =
    `- **Question:** ${a.question}\n` +
    (a.quote ? `- **Quote:** ${a.quote}\n` : '') +
    a.readings.map((r) => `- **Reading:** ${r}\n`).join('') +
    `- **Recommend:** ${a.recommend}\n- **Cost:** ${a.cost}\n`;
  const fm = {
    id: a.id,
    title: a.title?.trim() || a.question.slice(0, 80),
    question: a.question,
    kind: a.kind,
    section: '',
    order: 0,
    scope: { topics: a.topic === 'all' ? 'all' : [a.topic] },
    roles: [],
    names_instruments: a.namesInstruments,
    names_people: a.namesPeople,
    status: 'proposed',
    proposal: {
      ...(a.quote ? { quote: a.quote } : {}),
      readings: a.readings,
      recommend: a.recommend,
      cost: a.cost,
      searched: a.searched,
      nearest,
    },
  };
  const text = fileText(fm, body);
  assertValid(text, path, 'local', { repoRoot: dupRoots.repoRoot, localRoot: roots.localRoot });
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return path;
}

export function answer(id: string, a: AnswerArgs, roots: Roots): string {
  if (!(RULERS as readonly string[]).includes(a.by)) throw new Error(`--by must be exactly one of: ${RULERS.join(', ')} (got "${a.by}")`);
  if (!['accept', 'refuse', 'already'].includes(a.decision)) throw new Error(`decision must be accept, refuse or already`);
  need(a.words, 'words (Chris\'s answer, in his words)');
  const date = a.date ?? today();
  const path = join(roots.localRoot, 'proposals', `${id}.md`);
  const store = loadStore(roots).rulings;

  if (!existsSync(path)) {
    const hit = store.find((r) => r.id === id);
    throw new Error(
      hit
        ? `"${id}" is not open: it was already answered (status ${hit.status}, ${hit.path})`
        : `no proposal "${id}" at ${path}`,
    );
  }
  const { fm, body } = splitFile(readFileSync(path, 'utf8'), path);
  if (fm.status !== 'proposed' || fm.answer) throw new Error(`"${id}" was already answered (status ${fm.status}); a second answer is refused`);

  const answerFm: Record<string, unknown> = {
    decision: a.decision,
    ...(a.decision === 'already' ? { already_id: a.alreadyId } : {}),
    words: a.words,
    by: a.by,
    date,
  };

  if (a.decision !== 'accept') {
    if (a.decision === 'already') {
      need(a.alreadyId, 'alreadyId (the id of the ruling that already answers it)');
      const hit = store.find((r) => r.id === a.alreadyId);
      if (!hit) throw new Error(`already: no ruling "${a.alreadyId}" exists`);
      if (hit.status !== 'active') throw new Error(`already: ruling "${a.alreadyId}" is ${hit.status}, not active`);
    }
    const text = fileText({ ...fm, status: 'refused', answer: answerFm }, body);
    assertValid(text, path, 'local', roots, path);
    writeFileSync(path, text);
    return path;
  }

  // accept
  need(a.section, 'section (the RULINGS.md section the ruling joins)');
  const roles = a.roles ?? [];
  for (const r of roles) if (!(ROLES as readonly string[]).includes(r)) throw new Error(`role "${r}" is not one of ${ROLES.join(', ')}`);
  if (roles.includes('coder') && !a.coderLine?.trim()) throw new Error('a coder ruling needs a coder line (--coder-line): it is read by the coder');
  const toLocal = fm.names_people === true;
  const root = toLocal ? roots.localRoot : roots.repoRoot;
  const destRoot: 'repo' | 'local' = toLocal ? 'local' : 'repo';
  const dest = join(root, `${id}.md`);
  if (existsSync(dest)) throw new Error(`${dest} already exists`);
  const sameSection = store.filter((r) => r.root === destRoot && r.section === a.section && r.status !== 'proposed' && r.status !== 'refused');
  const order = sameSection.reduce((m, r) => Math.max(m, r.order), 0) + 1;

  const rulingBody =
    `- **Question:** ${fm.question}\n- **Ruling:** ${a.words}\n` +
    `- **Date and source:** ${date}, ${a.by}, proposal ${id}.\n`;
  const out: Record<string, unknown> = {
    id: fm.id,
    title: fm.title,
    question: fm.question,
    kind: fm.kind,
    section: a.section,
    order,
    scope: fm.scope,
    roles,
    names_instruments: fm.names_instruments,
    names_people: fm.names_people,
    ...(roles.includes('coder') ? { coder_line: a.coderLine!.trim(), coder_line_hash: bodyHash(rulingBody) } : {}),
    status: a.takesEffectWith ? 'waiting' : 'active',
    ...(a.takesEffectWith ? { takes_effect_with: a.takesEffectWith } : {}),
    ruled: { date, by: a.by, source: `proposal ${id}` },
    proposal: fm.proposal,
    answer: answerFm,
  };
  const text = fileText(out, rulingBody);
  assertValid(text, dest, destRoot, roots, path);
  mkdirSync(root, { recursive: true });
  writeFileSync(dest, text);
  unlinkSync(path); // one copy only
  return dest;
}

/** Every `waiting` ruling that takes effect with `revision` becomes `active`. Only the status line changes. */
export function activate(revision: string, roots: Roots): string[] {
  need(revision, 'revision');
  const ids: string[] = [];
  for (const r of loadStore(roots).rulings) {
    if (r.status !== 'waiting' || r.takes_effect_with !== revision) continue;
    const text = readFileSync(r.path, 'utf8');
    const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)!;
    const fmText = m[1];
    if (!/^status: waiting\s*$/m.test(fmText)) throw new Error(`${r.path}: cannot find a plain "status: waiting" line to change`);
    const next = text.replace(fmText, fmText.replace(/^status: waiting\s*$/m, 'status: active'));
    writeFileSync(r.path, next);
    ids.push(r.id);
  }
  return ids;
}

/** The open proposals (status `proposed`) of both roots: what `open` prints and `npm run waiting` lists. */
export function openProposalRulings(roots: Roots): Ruling[] {
  return loadStore(roots).rulings.filter((r) => r.status === 'proposed');
}

export function openProposals(roots: Roots): string {
  const open = openProposalRulings(roots);
  if (!open.length) return 'No open proposals.\n';
  const groups = new Map<string, Ruling[]>();
  for (const r of open) {
    const t = r.scope?.topics;
    const key = !t || t === 'all' ? 'all' : t.join(', ');
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const lines = [`# Open proposals (${open.length})`, ''];
  for (const [topic, rs] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(`## ${topic} (${rs.length})`, '');
    for (const r of rs.sort((a, b) => a.id.localeCompare(b.id))) lines.push(`- \`${r.id}\` — ${r.question}`);
    lines.push('');
  }
  return lines.join('\n');
}

export function runProposals(cmd: string, args: string[]): number {
  const roots: Roots = {
    repoRoot: resolve(flag(args, '--repo-root') ?? join(repoGitRoot(), REPO_ROOT)),
    localRoot: resolve(flag(args, '--local-root') ?? defaultLocalRoot()),
  };
  if (cmd === 'open') {
    process.stdout.write(openProposals(roots));
    return 0;
  }
  if (cmd === 'activate') {
    const ids = activate(flag(args, '--revision') ?? '', roots);
    console.log(ids.length ? `activated: ${ids.join(', ')}` : 'activated: none');
    return 0;
  }
  if (cmd === 'propose') {
    const np = flag(args, '--names-people');
    if (np !== 'true' && np !== 'false') throw new Error('--names-people must be true or false');
    const ni = flag(args, '--names-instruments');
    if (ni !== 'true' && ni !== 'false') throw new Error('--names-instruments must be true or false (does the text name a bill, roll call or person?)');
    const near = flagAll(args, '--nearest');
    const nearest =
      near.length === 1 && near[0] === 'none'
        ? ('none' as const)
        : near.map((n) => {
            const i = n.indexOf(':');
            if (i < 1) throw new Error(`--nearest "${n}" must look like <id>:<why>`);
            return { id: n.slice(0, i).trim(), why: n.slice(i + 1).trim() };
          });
    const path = propose(
      {
        id: flag(args, '--id') ?? '',
        title: flag(args, '--title'),
        question: flag(args, '--question') ?? '',
        kind: flag(args, '--kind') as Kind,
        topic: flag(args, '--topic') ?? '',
        quote: flag(args, '--quote'),
        readings: flagAll(args, '--reading'),
        recommend: flag(args, '--recommend') ?? '',
        cost: flag(args, '--cost') ?? '',
        searched: flag(args, '--searched') ?? '',
        nearest,
        namesPeople: np === 'true',
        namesInstruments: ni === 'true',
      },
      roots.localRoot,
      roots.repoRoot,
    );
    console.log(`wrote ${path}`);
    return 0;
  }
  // answer <id> --accept | --refuse | --already <id>
  const id = args[0] && !args[0].startsWith('--') ? args[0] : '';
  if (!id) throw new Error('usage: rulings answer <id> --accept|--refuse|--already <id> --by "<name>" --words "<text>"');
  const already = flag(args, '--already');
  const picks = [args.includes('--accept'), args.includes('--refuse'), already !== undefined].filter(Boolean).length;
  if (picks !== 1) throw new Error('give exactly one of --accept, --refuse, --already <id>');
  const roles = flag(args, '--roles');
  const path = answer(
    id,
    {
      decision: args.includes('--accept') ? 'accept' : args.includes('--refuse') ? 'refuse' : 'already',
      alreadyId: already,
      words: flag(args, '--words') ?? '',
      by: flag(args, '--by') as Ruler,
      section: flag(args, '--section'),
      takesEffectWith: flag(args, '--takes-effect-with'),
      date: flag(args, '--date'),
      roles: roles ? (roles.split(',').map((r) => r.trim()).filter(Boolean) as Role[]) : undefined,
      coderLine: flag(args, '--coder-line'),
    },
    roots,
  );
  console.log(`wrote ${path}`);
  return 0;
}
