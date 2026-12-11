/**
 * One-off converter, kept for the record: RULINGS.md -> one store file per `### ` ruling, plus `_frame.md`.
 *   tsx scripts/rulings/convert-rulings-md.ts <RULINGS.md> <out dir>
 * Ruling text is copied verbatim. Only the front matter (id, question, coder_line, ...) is new.
 * Spec: docs/superpowers/specs/2026-12-11-stance-skills-precedents-and-learning-design.md §8 step 2.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dump, JSON_SCHEMA } from 'js-yaml';
import { bodyHash } from './store.js';

/** [id, question, coder_line]. Order matches the page. The coder_line is the short form a Stage 5 coder is shown. */
type Draft = [string, string, string];

const DRAFTS: Record<string, Draft[]> = {
  'coding-rulings': [
    ['coding.furthest-act', 'Which rung does a record sit on when it states acts of two neighbouring rungs?',
      'A record that states acts of two neighbouring rungs sits on its furthest act, but each lower act must itself be stated; nothing is inferred from silence. Acts from both sides of the middle in one record give a blank, `adjacent-chairs`.'],
    ['coding.furthest-act-escape', 'Does an escape open to everyone change the rung a record sits on?',
      'The furthest-act rule applies only among acts that bind. If the record also states an escape that lets any person avoid the requirement, it sits on the escape\'s rung, even beside a stricter act such as a cure. An escape limited to named exemptions does not count.'],
    ['coding.small-body', 'How does the near-unanimous test work on a body of 10 or fewer members?',
      'On a body of 10 or fewer, the tally does not decide `near-unanimous`. Such a vote can carry a chair only if it was its own action item (not consent or en bloc) and the provision is the body\'s own choice, not a duty a higher law imposes. Bodies of 11 or more keep the 10%-No rule; every local body follows LR1 instead.'],
    ['coding.single-subject', 'When is a bill multi-subject?',
      'A bill is `multi-subject` when any operative part would be evidence for a different compass topic of the season being coded. Judge it against the season\'s served topic list.'],
    ['coding.higher-law-duty', 'Does a vote that carries out a higher-law duty show a position?',
      'On a body of 10 or fewer, a vote that carries out a duty a higher law imposes shows compliance, so the provision is `direction-only` (gate `higher-law-duty`). A choice the body makes within a higher law is its own and can seat. Local bodies of any size follow LR1.'],
    ['coding.gating', 'Which votes are gated, and never seat, on small and large bodies?',
      'On a body of 10 or fewer, a consent, en bloc or not-on-the-body\'s-own-motion vote never seats (gate `consent`), nor does a higher-law duty. On a body of 11 or more, only the 10%-No rule applies (gate `near-unanimous`). A local body of any size is gated as a body of 10 or fewer (LR1).'],
    ['coding.blank-spoke', 'Is a blank spoke a failure, and what does a pause or keep vote show?',
      'A blank spoke is a correct result. A vote to pause, keep or restore something, when no rung states keeping or restoring, shows a side only: blank `direction-only`. Ruling out another rung is not evidence for this one.'],
    ['coding.fallback-keeps-requirement', 'Does a fallback printed beside a stated requirement move the record off the requirement\'s rung?',
      'A fallback beside a stated requirement (a records match, an attestation route, an affidavit) does not move the record off the requirement\'s rung, unless the rung itself turns on that fallback.'],
    ['coding.off-question-records', 'How is a record coded when the ladder no longer asks its question?',
      '`record_kind` describes the record on this ladder\'s question. A vote or other record on a question the ladder no longer asks is `record_kind` = `none`, stays out of the T1 denominator, and its blank is classed `off-question`.'],
    ['coding.own-words-current-law', 'Do own words that back the jurisdiction\'s current law place a person on a rung?',
      'Own words that back the person\'s own jurisdiction\'s current law place them on the rung of the furthest act that law states, read from the law in force at the statement\'s date. Describing the law, or citing it only to oppose a new bill, does not count. If the law states no rung act, or acts from both sides of the middle, the record stays `direction-only` or `adjacent-chairs`.'],
    ['coding.exposure', 'What happens to items from an instrument the ladder or its annex names?',
      'An instrument the live ladder or its annex names is exposed. Its items stay in the test set and are scored apart from T1 and T3.'],
    ['coding.exposure-gold-row', 'What happens to a person with a gold row who is drawn into the test set?',
      'A person with a gold row on the topic who is drawn into the Stage 1 set stays in it with status `exposed`, and their items are scored apart from T1 and T3. Draw pools are never filtered for exposure before the draw.'],
  ],
  'census-and-test-set-rulings': [
    ['census.companion-bills', 'How are companion bills counted, and when is the identity check done?', ''],
    ['census.one-record', 'What counts as one record in a census?', ''],
    ['census.votes-data-first', 'Where does a census take its roll calls and voter ids from?', ''],
    ['census.election-office-funding', 'Does a ban on private funding of election offices make a bill multi-subject?', ''],
    ['census.operative-text', 'When does a record count toward the census gate?', ''],
    ['census.own-penalty', 'Is a law\'s own penalty a second subject?', ''],
    ['census.tax-break-own-subject', 'Is a tax break that serves only the bill\'s own subject a second subject?', ''],
    ['census.coverage-mandate', 'Is a coverage mandate on every insurer a second subject?', ''],
    ['census.fossil-fuel-burning', 'Is a rule on burning or moving fossil fuel evidence on fossil-fuel production?', ''],
    ['census.stage1-sampling', 'How is the Stage 1 test set sampled?', ''],
    ['census.stage1-extensions', 'How does Stage 1 sampling treat federal acts, floor amendments, overrides and sponsors?', ''],
    ['census.draw-pools-roster', 'Who may be drawn into a Stage 1 pool?', ''],
  ],
  'process-rulings': [
    ['process.stage5-slim-sessions', 'How must a Stage 5 run be started?', ''],
    ['process.no-expert-review', 'Are revisions applied without expert review?', ''],
    ['process.validators-default-readings', 'Do blind validators get the pre-registered default readings?', ''],
    ['process.third-draft', 'May a third draft be written after Stage 3?', ''],
    ['process.voter-placement-t7', 'What is the Stage 3 voter-placement test?', ''],
    ['process.replace-unpublished-revision', 'How is a draft handled that replaces an approved, unpublished revision?', ''],
  ],
  'stage-5-rulings': [
    ['stage5.sponsorship-near-unanimous', 'Can a sponsorship of a near-unanimous bill seat anyone?',
      'A sponsorship of a bill whose every counted final floor vote is near-unanimous is gated like the vote and cannot seat anyone. A sponsorship of a bill with no floor vote on file is not gated. A gated act never makes a record two-sided.'],
    ['stage5.local-records-own-words', 'Can a local ordinance or resolution seat a person on its own?',
      'A local ordinance or resolution may support a person\'s own words on the topic but never seats anyone alone, and a local law that only decides which level may set a rule stays `adjacent`. This applies only where the city holds no lever; where it does, LR1 applies.'],
    ['stage5.shown-quotes-no-hold', 'Do own-words quotes shown to voters need a human review first?',
      'A person\'s own words shown as "own words, not on the scale" go live without human review once the AI quote check confirms the passage is on its source page word for word, is their own words, and is on the topic. A failed check keeps it off the page.'],
    ['stage5.own-words-hold', 'When does the human hold on own-words seats end?',
      'A seat on own words alone keeps the `statement-evidence` human hold until a blind gold sample of own-words seats on that topic agrees with the coder at the Stage 3 bar (95% or more). The hold is retired per topic; it is retired for `voting-rights` and `gun-policy`, and other topics keep it.'],
    ['stage5.joint-seat', 'Does a seat on own words plus a legislative record take the own-words hold?',
      'A seat on own words together with a legislative record (a vote, sponsorship or other act on an instrument, not a local record) is record evidence. It goes through the record gate and does not take the `statement-evidence` hold. Own words alone, or with a local record, keep the hold.'],
    ['stage5.early-check-bar', 'When does the Stage 5 early check stop the run?',
      'The early check stops the run when "doesn\'t fit" is more than 1 in 5 of the people with any on-topic evidence, or any single theme holds more than 1 in 10 of them. Cases whose only record is a No vote (`nay-only`) or a gated vote are counted apart and left out of both bars.'],
    ['stage5.early-check-sample', 'May the early check run on a sample of a large unit?',
      'When a unit is large, the early check may run on a seeded random sample, with the seed and draw recorded before the draw. The rest of the unit is researched after the check passes.'],
    ['stage5.candidate-connection', 'Is a Candidate Connection survey answer the candidate\'s own words?',
      'A candidate\'s own answer to Ballotpedia\'s Candidate Connection survey counts as their own words and may seat them, even as their only source. The source must link the `#Campaign_themes` section and the quoted words must sit inside it. Such a seat always goes to a person for review. Every other Ballotpedia page still cannot seat anyone alone.'],
    ['stage5.ballotpedia-survey-only', 'Which Ballotpedia pages may be cited in a row?',
      'The Candidate Connection survey answer, linked as `#Campaign_themes`, is the only Ballotpedia page that may be cited. A bio, election, measure or news page may lead you to a record but never goes in a row\'s sources or evidence, blanks included. The stance gate refuses it.'],
    ['stage5.joint-statement', 'Is a small group\'s joint statement each signer\'s own words?',
      'A statement put out jointly by a small, named group (for example a state\'s two senators) counts as each signer\'s own words. A statement from a whole party or caucus, or a letter signed by dozens, does not. When such a quote is shown blinded, "we" becomes "I".'],
    ['stage5.would-have-voted', 'Does a "would have voted" statement pass the on-topic check?',
      'A statement that only says how the person would have voted on a bill, and names nothing the question asks about, fails the quote check\'s `on_topic` test, even when the bill has parts on the question.'],
    ['stage5.party-word-in-address', 'May a source\'s web address carry a party word?',
      'A source\'s web address may carry a party word (a caucus site, for example). Only what a reader is shown as text, shown quotes and evidence snippets, must be free of party labels. Do not leave such sources off.'],
    ['stage5.losers-research-stays', 'Is a losing candidate\'s written research removed after the election?',
      'Once a person\'s Stage 5 research is written to the draft season, it stays even if they lose their race. Losing only takes them out of the next round\'s search and coding.'],
    ['stage5.refresh-unchanged-value', 'Does a re-code that keeps the stance value but changes the reasoning go back to review?',
      'When a re-code keeps a person\'s stance value but changes the reasoning, sources or evidence, the write batch refreshes that row without a new review row. The value is never written, and the old text goes to a refresh-undo file first. A row with a written position summary, or a pair with a pending review row, is left alone.'],
    ['stage5.finding-aids-not-sources', 'May OnTheIssues or Wikipedia be cited as stance evidence?',
      'OnTheIssues and Wikipedia are finding aids only: use them to find a primary source, then cite that. Neither is cited as evidence or listed as an "examined" old source on a blank row. A blank that replaces an answer resting only on them is written as an outcome row with no source and no review row.'],
    ['stage5.blank-to-v6-reason', 'Which V6 reason does a blank listed as "not in research.csv" get?',
      'A blank that is off the question, shows no side, or rests only on a gated record maps to `no-evidence`. A blank whose evidence shows a side but not a rung maps to `direction-only`.'],
    ['stage5.party-labels', 'How are party labels kept from readers?',
      'No reader should get a party as a shortcut. A quote shown to voters or Stage 3 test voters replaces each party label with a bracketed neutral word from the fixed list, so the edit is visible. An evidence snippet is never edited: pick a stretch with no party label or drop it. The quote check fails a passage for a party only when the party is its point.'],
    ['stage5.position-summaries', 'What rules govern position summaries?',
      'A position summary is a short text in our own words, with numbered citations, for everyone with saved evidence on the topic. It shows no direction marker and has no compass effect. Every sentence needs a passing check on its exact text (two independent Claude checks). It is one to five sentences, opens with a plain line on which way the person leans or that the record is mixed, and describes bills only as their stored text shows. It never seats anyone.'],
    ['stage5.concur-vote', 'When is a vote to concur a vote on the bill?',
      'A floor vote "to Concur" counts as a vote on the bill only when the record says what it concurs in is the other chamber\'s passage to be engrossed. A concurrence in anything else stays a motion and gets no line. A record that does not say what came from the other chamber, or says it twice, is refused.'],
  ],
  'local-rulings': [
    ['local.lr1', 'Which vote rule applies to every local body?',
      'One vote rule for every local body of any size: a named vote counts if it was the body\'s own action item (not consent, not en bloc) and the provision is the body\'s own choice (not a duty a higher law imposes). The tally does not gate it; a unanimous vote counts. It replaces the 10%-No rule for local bodies.'],
    ['local.lr2', 'Does `item_kind` decide whether a local vote counts, or how?',
      '`item_kind` decides how a vote counts, not whether. `policy`: one vote is a record. `project`: counts only inside a pattern (LR3). `step`: never counts. `statement`: see LR5. Set `item_kind` from the full text, never from a title.'],
    ['local.lr3', 'What is a pattern of local votes, and what can it do?',
      'A pattern is one member\'s Yes/No votes across `project` items on one topic, with at least 5 votes the member cast, and it always prints its count. It shows a side only and never picks a rung alone. It can seat only together with the member\'s own words or a `policy` record. Every vote in it must pass LR1 and LR4 and be a confirmed vote.'],
    ['local.lr4', 'Do consent and en bloc local votes count?',
      'A consent-agenda or en bloc vote never counts, even with a recorded roll call. An item pulled off the consent agenda and voted on separately counts. A consent item stays in the inventory as a lead.'],
    ['local.lr5', 'Whose own words is a statement resolution?',
      'A statement resolution is own words for its sponsors and co-sponsors only. For a member who only voted, the Yes or No shows a side and may support other evidence. A sponsor\'s seat on it is an own-words seat and keeps the `statement-evidence` hold.'],
    ['local.lr6', 'How is the annual budget adoption tagged?',
      'The vote to adopt an annual budget is tagged `none`, subject "annual budget adoption", for every annual budget the council adopts or reviews as a whole, an agency\'s included. A separate vote on one funding choice counts, tagged by what it funds. A member\'s own words explaining a budget vote stay usable as own words.'],
    ['local.lr7', 'What does a No vote show on a local record?',
      'A No vote shows a side only (`nay-only`).'],
    ['local.lr8', 'What is a mayor\'s record?',
      'A mayor\'s record is a signature, a veto, a proposed ordinance or budget, or an executive order. A signature on an ordinance the council passed unanimously shows a side only.'],
    ['local.lr9', 'Is a council member\'s plan commission vote a record?',
      'A council member\'s vote on the plan commission is a lead, not a record. Their council vote on the same item is the record.'],
    ['local.lr10', 'How are procedural votes, motion entries and unread amendments tagged?',
      'A procedural vote takes its item\'s topic with `item_kind` `step`, so it never counts. Every motion with a recorded roll call or printed tally is its own inventory entry. An amendment or condition whose text was not read takes its parent\'s topic as a lead, with `text not read: <reason>`, never `none`.'],
    ['local.lr11', 'How are annexations, boards, amendments, meeting motions and permit rules tagged?',
      'Five tagging rules: an annexation is `growth-and-development` (its fiscal plan a `step`); creating or restructuring a board is `none` unless the instrument changes a topic rule; an amendment keeps its parent\'s topic unless it only corrects a name or number; a meeting motion naming one item takes its topic as a `step`; and tag by what the text changes, not its title. Rules on who may receive a city business permit or incentive are `economic-development`.'],
    ['local.lr12', 'How are agency budgets, conservation districts, development-area parcels, affordability code changes and environmental statements tagged?',
      'Five tagging rules: an agency\'s whole annual budget is `none`; a conservation or historic district over a residential area is `residential-zoning`; correcting parcels in an economic development area is `none`, but creating one or pledging its revenue is `economic-development`; a zoning change with an affordability mechanism is `housing`; a statement against a project for its environmental effect is `local-environment`.'],
    ['local.lr13', 'How are relief procedures, conditions on another topic and affordability tagged?',
      'A zoning change that only alters how relief or an approval is granted is `none`, adjacent `residential-zoning`. A condition whose own text acts on another topic takes that topic. `housing` needs a mechanism that makes or keeps units affordable; a text that only permits a kind of building or use is `residential-zoning`.'],
    ['local.lr14', 'How is a one-trade licence ordinance tagged?',
      'A licence the city requires of one trade (the Bloomington towing-licence ordinance) is tagged `economic-development`, under the business-permit rule. Ruled "for now": it may be narrowed when `economic-development` is vetted.'],
    ['local.lr15', 'How is a rezoning of one site tagged when residential zoning is involved?',
      'A rezoning of one site is `residential-zoning` when either its current or proposed zoning is residential, including taking land out of residential zoning. A rezoning between two non-residential districts is `none`. An agenda item with no motion and no vote is `none`.'],
    ['local.lr16', 'How is adding a parcel to an existing city lease tagged?',
      'An amendment that adds a parcel to an existing lease of city land is `none`, a routine property transaction, adjacent `economic-development`. A new lease, subsidy or incentive deal for a business stays `economic-development`.'],
    ['local.lr17', 'Can minutes that print only the tally confirm a worked-out vote?',
      'Where minutes print attendance, the tally and the minority\'s names but not the Yes names, a worked-out Yes vote is confirmed only when the members present, minus those named No or abstaining, equal the printed Ayes exactly. The row says `basis: "attendance-closure"`, and `local:trust --check` refuses it unless the closure is exact.'],
    ['local.lr18', 'Is adopting a HUD Consolidated Plan or Annual Action Plan a higher-law duty?',
      'A council vote adopting the city\'s HUD Consolidated Plan or Annual Action Plan is gated `higher-law-duty` (list it in `duties.json`). A separate vote on one use of those funds is judged on its own.'],
  ],
  'topic-scoped-readings': [
    ['gun-policy.s4-s5-readings', 'On gun-policy, how do carry widenings and gun-crime parts read against the licence rule and the single-subject test?',
      'Gun-policy revision 5 only. S4: a carry widening that keeps the permit sits at rung 3 and does not conflict with a rung 3 act or a rung 3 ban on carrying in named places; it still conflicts with a type ban, and a permit repeal conflicts with rungs 1 to 3. S5: a part that creates or changes a gun crime, or only changes a cross-reference, does not make a firearms bill multi-subject.'],
    ['gun-policy.officer-carry-out-of-scope', 'On gun-policy, is carry for officers or one named professional group in scope?',
      'Gun-policy revision 5 only. A bill that only widens carry for law-enforcement officers, one named professional group, school staff, or state officers at the capitol is out of scope (`adjacent`): it neither seats nor blanks anyone and does not make a record two-sided. Read another part of the same bill on its own.'],
    ['gun-policy.rung4-acts', 'On gun-policy, which carry-permit and emergency changes count as a rung 4 act?',
      'Gun-policy revision 5 only. A law that keeps the carry permit is a rung 4 act only when the applicant must pay, prove or do less (a lower fee, a fee waiver, more counting training, a training waiver). Changes to paperwork handling, a narrow situation, or stopping a governor from limiting guns in an emergency are `direction-only`. Repealing an existing emergency carry limit, or carry in one more kind of place, stays rung 4.'],
    ['gun-policy.r5-l-owner-list-ban', 'On gun-policy, is a ban on gun-owner lists where no registry exists a rung 5 act?',
      'Gun-policy revision 5 only. A law that forbids a government list of gun owners where no registration requirement exists repeals nothing, so it is not a rung 5 act: it shows the loosening side only (`direction-only`). Repealing an existing registration requirement is still rung 5.'],
    ['gun-policy.r5-az-accessory-off-ban', 'On gun-policy, was taking an accessory off a ban that excepts only federal registration a rung 5 act?',
      'Reversed by "revision 6" (2026-11-21 and 2026-11-22): suppressors now show a side only and short-barrel guns are rung 4. Kept for the record; do not apply the old rung 5 reading.'],
    ['gun-policy.revision-6-rung4', 'On gun-policy revision 6, what does rung 4 cover, and what do suppressor bills show?',
      'Gun-policy revision 6 only. Rung 4 is "Make buying, having or carrying a gun easier": a bill that removes or cuts back a general limit on buying or having a gun (buyer check, waiting period, buying age, permit to buy, red-flag law, type ban, a short-barrel gun taken off a state ban) is a rung 4 act. A suppressor-only bill shows the loosening side only and seats no one.'],
    ['education-equity-programs.r1-single-subject', 'On education-equity-programs, when does a separate part make a bill multi-subject?',
      'Education-equity-programs revision 2 only. A separate operative part makes a bill multi-subject only when it acts outside K-12 schools. K-12 harassment, hiring and Title VI parts of a school equity instrument, and preparation standards for K-12 staff, stay inside the topic.'],
    ['voting-rights.d3-cq4-dc1', 'On voting-rights, where is the line between rung 3 and rung 4 for ID laws with sworn statements?',
      'Voting-rights revisions 4 and 5 only. A sworn-statement path open to any voter with a reasonable impediment keeps a law at rung 3 even with a cure; sworn statements only for named exemptions leave it at rung 4. A statement limited to people never issued any listed ID number is a named exemption. A mail-ballot request-ID rule whose failure still lets the ballot count on other documents does not meet rung 4.'],
    ['voting-rights.f-q2-citizenship-documents', 'On voting-rights, where does a record sit that requires documents proving citizenship to register?',
      'Voting-rights revision 5 only. A record that requires a document proving citizenship to register sits on rung 5 whatever ballot rule it also states, an exception to the `adjacent-chairs` line for this topic.'],
    ['voting-rights.h-p1-fallback-not-stated', 'On voting-rights, where does a photo-ID rule sit when its own text states no sworn-statement path?',
      'Voting-rights revision 5 only. A photo-ID requirement whose own text states no sworn-statement path open to any voter sits at rung 4, with or without a cure. Exceptions left to later law with none named are no escape. A person with a stated-escape record (3) and a silent photo-ID record (4) sits at 3; a stated polls escape beside a mail-ballot ID record sits at 4.'],
    ['gun-policy.q5-federal-bar-on-permits', 'On gun-policy, where does a federal bill barring state carry permits sit?',
      'Gun-policy revision 4 only. A federal bill that bars states from requiring a carry permit is on-question and sits on rung 5: it states the carry rule, not only which level decides.'],
    ['gun-policy.j7-d4-single-subject', 'On gun-policy, do self-defense parts or immigration notices in a gun law make it multi-subject?',
      'Gun-policy revision 4 only. A self-defense part (no duty to retreat, a justifiable-homicide line) is not `judicial-criminal-justice` evidence, and a background-check notice to immigration enforcement is not `deportation` evidence. Neither makes a gun law multi-subject.'],
  ],
};

const SECTION_KIND: Record<string, string> = {
  'coding-rulings': 'coding',
  'census-and-test-set-rulings': 'census',
  'process-rulings': 'process',
  'stage-5-rulings': 'coding',
  'local-rulings': 'local',
  'topic-scoped-readings': 'ladder',
};
const SECTION_ROLES: Record<string, string[]> = {
  'coding-rulings': ['coder'],
  'census-and-test-set-rulings': ['census'],
  'process-rulings': ['desk'],
  'stage-5-rulings': ['coder'],
  'local-rulings': ['coder'],
  'topic-scoped-readings': ['coder'],
};
/**
 * Per-ruling role overrides (review of Task 6, fix round 1, 2026-12-11): rulings that govern the validator or the
 * desk, not the coder, so they stay off coder sheets. A ruling with no coder role carries no coder_line.
 */
const ROLE_OVERRIDES: Record<string, string[]> = {
  'coding.exposure': ['validator'],
  'coding.exposure-gold-row': ['validator'],
  'stage5.early-check-bar': ['desk'],
  'stage5.early-check-sample': ['desk'],
  'stage5.losers-research-stays': ['desk'],
  'stage5.refresh-unchanged-value': ['desk'],
  'stage5.own-words-hold': ['desk', 'validator'],
  'stage5.shown-quotes-no-hold': ['desk', 'validator'],
  'stage5.joint-seat': ['desk', 'validator'],
  'stage5.position-summaries': ['desk'],
};
/** Rulings that apply to local bodies only (`scope.levels`): kept off state and federal coder sheets. */
const LOCAL_ONLY_IDS = new Set([
  'coding.small-body',
  'coding.higher-law-duty',
  'coding.gating',
  ...Array.from({ length: 18 }, (_, i) => `local.lr${i + 1}`),
]);
/** Entries the page itself says are reversed: stored as replaced (spec §6.1), still rendered. id -> replaced_by. */
const REPLACED_BY: Record<string, string> = {
  'gun-policy.r5-az-accessory-off-ban': 'gun-policy.revision-6-rung4',
};
const TOPIC_KEYS = ['gun-policy', 'education-equity-programs', 'voting-rights'];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const INSTRUMENT = /\b[A-Z]{1,3}[- ]?\d{1,5}\b|H\.R\.|S\. ?\d|roll call \d+/;

export function convert(md: string, outDir: string): { id: string; title: string; defaulted: boolean }[] {
  const lines = md.split(/(?<=\n)/);
  const frame: string[] = [];
  const entries: { section: string; title: string; body: string }[] = [];
  let section = '';
  let sectionHasEntries = false;
  let cur: { section: string; title: string; body: string } | null = null;
  for (const line of lines) {
    if (/^### /.test(line)) {
      if (cur) entries.push(cur);
      cur = { section, title: line.slice(4).replace(/\n$/, ''), body: '' };
      if (!sectionHasEntries) frame.push(`<!-- entries: ${section} -->\n`);
      sectionHasEntries = true;
    } else if (/^## /.test(line)) {
      if (cur) entries.push(cur);
      cur = null;
      section = slug(line.slice(3));
      sectionHasEntries = false;
      frame.push(line);
    } else if (cur) cur.body += line;
    else frame.push(line);
  }
  if (cur) entries.push(cur);

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, '_frame.md'), frame.join(''));

  const perSection = new Map<string, number>();
  const report: { id: string; title: string; defaulted: boolean }[] = [];
  const used = new Set<string>();
  for (const e of entries) {
    const drafts = DRAFTS[e.section];
    if (!drafts) throw new Error(`no drafts for section ${e.section}`);
    const idx = perSection.get(e.section) ?? 0;
    perSection.set(e.section, idx + 1);
    const d = drafts[idx];
    if (!d) throw new Error(`more entries than drafts in ${e.section}`);
    const [id, question, drafted] = d;
    if (used.has(id)) throw new Error(`duplicate id ${id}`);
    used.add(id);

    // Date and source: first such line, plus its continuation lines, up to the next bullet.
    const bl = e.body.split('\n');
    const start = bl.findIndex((l) => l.startsWith('- **Date and source:**'));
    if (start === -1) throw new Error(`${id}: no Date and source line`);
    let end = start + 1;
    while (end < bl.length && !/^- \*\*|^\s*$/.test(bl[end])) end++;
    const block = bl.slice(start, end).join(' ').replace(/- \*\*Date and source:\*\*\s*/, '').replace(/\s+/g, ' ').trim();
    const date = /\d{4}-\d{2}-\d{2}/.exec(block)?.[0];
    if (!date) throw new Error(`${id}: no date in "${block}"`);
    let by = 'Chris Andrews';
    let defaulted = false;
    if (id === 'local.lr1') by = 'Chris Cantrell';
    else if (!/Chris Andrews|runner/.test(block)) defaulted = true;

    const topic = TOPIC_KEYS.find((t) => e.section === 'topic-scoped-readings' && e.title.startsWith(t + ' '));
    const roles = ROLE_OVERRIDES[id] ?? SECTION_ROLES[e.section];
    const fm: Record<string, unknown> = {
      id,
      title: e.title,
      question,
      kind: SECTION_KIND[e.section],
      section: e.section,
      order: idx + 1,
      scope: {
        topics: e.section === 'topic-scoped-readings' ? [topic ?? e.title.split(' ')[0]] : 'all',
        ...(LOCAL_ONLY_IDS.has(id) ? { levels: ['local'] } : {}),
      },
      roles,
      names_instruments: INSTRUMENT.test(e.body),
      names_people: false,
      ...(roles.includes('coder') ? { coder_line: drafted, coder_line_hash: bodyHash(e.body) } : {}),
      status: REPLACED_BY[id] ? 'replaced' : 'active',
      ...(REPLACED_BY[id] ? { replaced_by: REPLACED_BY[id] } : {}),
      ruled: { date: id === 'local.lr1' ? '2026-12-06' : date, by, source: block },
    };
    if (roles.includes('coder') && !drafted) throw new Error(`${id}: coder entry without coder_line`);
    const yaml = dump(fm, { schema: JSON_SCHEMA, lineWidth: -1 });
    writeFileSync(join(outDir, `${id}.md`), `---\n${yaml}---\n${e.body}`);
    report.push({ id, title: e.title, defaulted });
  }
  for (const [s, n] of perSection) {
    if (DRAFTS[s].length !== n) throw new Error(`${s}: ${n} entries but ${DRAFTS[s].length} drafts`);
  }
  return report;
}

const [src, out] = process.argv.slice(2);
if (src && out) {
  const report = convert(readFileSync(src, 'utf8'), out);
  for (const r of report) console.log(`${r.id}\t${r.title}${r.defaulted ? '\t[ATTRIBUTION DEFAULTED]' : ''}`);
  console.log(`wrote ${report.length} rulings and _frame.md to ${out}`);
}
