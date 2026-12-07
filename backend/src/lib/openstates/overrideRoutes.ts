/**
 * overrideRoutes.ts — read the list `convert.py --override-routes` writes (task ID-8 step 6).
 *
 * name_overrides.json holds hand-checked fixes for voters and sponsors Open States did not tie to a person, or tied
 * to the wrong one (backend/scripts/stage5/openstates/README.md, "A voter Open States could not name"). Its rules —
 * label entries, person entries, the other-chamber rule, a roll call filed under the whole legislature — live in
 * convert.py alone (choose_person). convert.py writes, by Open States row id, each dump row an entry moves; the
 * importer keeps that row under the member it names (billHistory.ts). No rule is copied here.
 *
 * The file must be written for this extract and these name_overrides.json bytes, or it is refused: a stale list
 * would move rows by entries that are gone.
 */
import fs from 'node:fs';
import path from 'node:path';
import { sha256File } from './legislatureHistory.js';

export interface OverrideRoute {
  /** The Open States session identifier of the row. */
  session: string;
  /** The person Open States tied the row to, or null. The importer refuses a row the extract ties to someone else. */
  from: string | null;
  /** The person name_overrides.json names. */
  to: string;
  /** `label`: an entry for a printed name ("<ST>:<session>:<chamber>:<label>"); `person`: "<ST>:<session>:person:<id>". */
  by: 'label' | 'person';
}

/** Row id → route. `votes` are personvote ids; `sponsorships` billsponsorship ids. */
export interface OverrideRoutes {
  votes: Record<string, OverrideRoute>;
  sponsorships: Record<string, OverrideRoute>;
}

/** Read and check a routes file. Throws on another state, another extract or other name_overrides.json bytes. */
export function readOverrideRoutes(file: string, state: string, extractDir: string, overridesFile: string): OverrideRoutes {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (j.state !== state) throw new Error(`${file}: written for ${j.state}, not ${state}`);
  const meta = JSON.parse(fs.readFileSync(path.join(extractDir, 'extract.json'), 'utf8'));
  if (j.extract_meta?.extracted_at !== meta.extracted_at || j.extract_meta?.dump !== meta.dump) {
    throw new Error(`${file}: written for another extract (${j.extract_meta?.dump} ${j.extract_meta?.extracted_at}; this one ${meta.dump} ${meta.extracted_at}). Re-run convert.py --override-routes.`);
  }
  if (j.name_overrides_sha256 !== sha256File(overridesFile)) {
    throw new Error(`${file}: written for other name_overrides.json bytes (stale). Re-run convert.py --override-routes.`);
  }
  return { votes: j.votes ?? {}, sponsorships: j.sponsorships ?? {} };
}
