import { spawnSync } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const DIR = dirname(fileURLToPath(new URL('./first_names.py', import.meta.url)));
/** true when first_names.py says the text prints the person's name */
const prints = (names: string[], last: string, text: string) => {
  const r = spawnSync('python3', ['-I', '-c', 'import json,sys\nsys.path.insert(0,sys.argv[1])\nimport first_names as f\nn,l,t=json.loads(sys.argv[2])\nprint(f.full_rx(n,l).search(f.fold(t)))', DIR, JSON.stringify([names, last, text])], { encoding: 'utf8' });
  expect(r.stderr).toBe('');
  return r.stdout.trim() === 'True';
};

describe('first_names.py', () => {
  // The first four were dropped by the rule "same first three letters".
  it.each([
    [['Thomas DiNapoli'], 'DiNapoli', 'Tom DiNapoli Comptroller'],
    [['Mike Moyle'], 'Moyle', 'Speaker Michael Moyle said'],
    [['C. Scott Bounds'], 'Bounds', 'State Rep. Scott Bounds (R-HD 44)'],
    [['William Tong'], 'Tong', 'Bill Tong, attorney general'],
    [['Robert "Rob" Beiswenger'], 'Beiswenger', 'Rob Beiswenger'],
    [['Charles Kopp', 'Chuck Kopp'], 'Kopp', 'Chuck A. Kopp'],
    [['Matt Gress'], 'Gress', 'Matthew Gress'],
  ])('%j is on the page', (names, last, text) => expect(prints(names, last, text)).toBe(true));

  it.each([
    [['Thomas DiNapoli'], 'DiNapoli', 'Anna DiNapoli of Ohio'],
    [['Ted Lauzen'], 'Lauzen', 'Bill Lauzen'],
    [['Ed Harbison'], 'Harbison', 'Frank Harbison'],
    [['Mike Moyle'], 'Moyle', 'Mike Moyles'],
  ])('%j is somebody else', (names, last, text) => expect(prints(names, last, text)).toBe(false));
});
