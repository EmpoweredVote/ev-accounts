/**
 * codebook.ts — read the two facts a pre-registration is pinned to from the tagging codebook
 * (docs/codebook/local-inventory-tagging.md): its version (the title line) and its worked-case ids
 * (section "8. Worked-case ids", one id per line in a fenced block).
 *
 * The pre-registration must name the same version and exclude every worked case (agreement on a worked case is
 * copied, not independent). A file in which either fact cannot be found is an error, never a pass. Pure.
 */

export interface Codebook {
  version: string;
  workedIds: string[];
}

export function parseCodebook(text: string): Codebook {
  const title = /^# Local inventory tagging codebook — version (\d+\.\d+)\s*$/m.exec(text);
  if (!title) throw new Error('the tagging codebook has no "# Local inventory tagging codebook — version <x.y>" title line');
  const section = /^## 8\. Worked-case ids\s*$([\s\S]*?)(?=^#{1,2} |(?![\s\S]))/m.exec(text);
  const block = section ? /```[^\n]*\n([\s\S]*?)```/.exec(section[1]) : null;
  const workedIds = block ? block[1].split('\n').map((l) => l.trim()).filter((l) => l !== '') : [];
  if (workedIds.length === 0) throw new Error('the tagging codebook has no "## 8. Worked-case ids" section with a fenced list of ids');
  return { version: title[1], workedIds };
}

/** "1.3" -> "1". A major bump (a rule changed) makes every city trusted under the old major stale. */
export const majorOf = (version: string): string => version.split('.')[0];
