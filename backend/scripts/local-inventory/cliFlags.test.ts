import { describe, expect, it } from 'vitest';
import { checkArgs, documentedFlags, subcommandOf } from './cliFlags.js';

describe('checkArgs: every local CLI checks its argv against one list', () => {
  it('accepts a full plant command, with or without --with', () => {
    const base = ['--file', '/c/full.json', '--roster', '/c/r.json', '--known', '/c/k.json', '--topics', '/t.json', '--store', '/c/store-staging'];
    expect(checkArgs('local:plant', base).errors).toEqual([]);
    expect(checkArgs('local:plant', [...base, '--with', '/c/deep.json']).errors).toEqual([]);
  });
  it('names an unknown flag, a missing required one and a value-less one', () => {
    expect(checkArgs('local:plant', ['--file', '/f', '--roster', '/r', '--known', '/k', '--topics', '/t', '--store', '/s', '--deep', '/d']).errors).toEqual(['unknown flag --deep']);
    expect(checkArgs('local:plant', ['--file', '/f']).errors).toEqual(['missing --roster', 'missing --known', 'missing --topics', 'missing --store']);
    expect(checkArgs('local:plant', ['--file', '--roster', '/r', '--known', '/k', '--topics', '/t', '--store', '/s']).errors).toEqual(['--file needs a value']);
  });
  it('a one-off flag given twice is an error; a repeatable one is not', () => {
    expect(checkArgs('local:known', ['--store', '/s', '--known', '/a', '--known', '/b', '--roster', '/r', '/f']).errors).toEqual(['--known given 2 times']);
    expect(checkArgs('local:agreement', ['--first', '/a', '--first', '/b', '--draw', '/d', '--pass1', '/1', '--pass2', '/2', '--hidden', '/h', '--out', '/o']).errors).toEqual([]);
  });
  it('picks the subcommand from the first word or the mode flag', () => {
    expect(subcommandOf('local:sample', ['prereg', '--city', 'place:1800001'])).toBe('prereg');
    expect(subcommandOf('local:trust', ['--check', '--city', '/c'])).toBe('--check');
    expect(subcommandOf('local:trust', ['write'])).toBe('write');
    expect(checkArgs('local:sample', ['nope']).errors[0]).toMatch(/no subcommand/);
  });
  it('trust write needs both transcripts; --check does not take them', () => {
    const w = ['write', '--city', '/c', '--topics', '/t', '--codebook', '/cb'];
    expect(checkArgs('local:trust', w).errors).toEqual(['missing --transcript-pass1', 'missing --transcript-pass2']);
    expect(checkArgs('local:trust', ['--check', '--city', '/c', '--topics', '/t', '--codebook', '/cb', '--transcript-pass1', '/x']).errors).toEqual(['unknown flag --transcript-pass1']);
  });
  it('files: required where the CLI reads them, refused where it does not', () => {
    expect(checkArgs('local:validate', ['--topics', '/t']).errors).toEqual(['no file given']);
    expect(checkArgs('local:validate', ['--topics', '/t', '--strict', '--roster', '/r', '--store', '/s', '/f.json']).errors).toEqual([]);
    expect(checkArgs('local:census', ['--topic', 'x', '--city', '/a', '--city', '/b', '--duties', '/d', '--topics', '/t', '--codebook', '/c', '--out', '/o', 'stray']).errors).toEqual(['1 unexpected argument(s)']);
  });
});

describe('documentedFlags', () => {
  it('separates the flags a line uses from those it shows as required (outside brackets)', () => {
    const d = documentedFlags('draw --prereg <a> --full <a> [--deep <a>] --out <a> [--city <x>]...');
    expect(d.used).toEqual(['--prereg', '--full', '--deep', '--out', '--city']);
    expect(d.unbracketed).toEqual(['--prereg', '--full', '--out']);
  });
});

describe('the parsers use the list: an unknown flag exits 2 before anything is read', () => {
  it('trust, plant and census name the unknown flag', async () => {
    const { main: trustMain } = await import('./trust.js');
    const { main: plantMain } = await import('./plant.js');
    const { runCensus } = await import('./census.js');
    const said: string[] = [];
    const log = (s: string) => said.push(s);
    const err = console.error;
    console.error = (s: string) => said.push(String(s));
    try {
      expect(trustMain(['write', '--city', '/c', '--topics', '/t', '--codebook', '/cb', '--transcript-pass1', '/a', '--transcript-pass2', '/b', '--bogus', 'x'], log)).toBe(2);
      expect(said.pop()).toMatch(/^usage: .*unknown flag --bogus/);
      expect(trustMain(['--check', '--city', '/c', '--topics', '/t', '--codebook', '/cb', '--codebook-version', '1.0'], log)).toBe(2);
      expect(said.pop()).toMatch(/unknown flag --codebook-version/);
      expect(plantMain(['--file', '/f', '--roster', '/r', '--known', '/k', '--topics', '/t', '--store', '/s', '--deep', '/d'], log)).toBe(2);
      expect(said.join('\n')).toMatch(/unknown flag --deep/);
      said.length = 0;
      expect(runCensus(['--topic', 'x', '--city', '/a', '--duties', '/d', '--topics', '/t', '--codebook', '/c', '--out', '/o', '--roster', '/r'])).toBe(2);
      expect(said.join('\n')).toMatch(/unknown flag --roster/);
    } finally {
      console.error = err;
    }
  });
});

/** Fix wave 3, minors 6 and 10. */
describe('checkArgs: paths documented as absolute, and value-less flags', () => {
  it('a relative path given to a path flag is an error saying "give an absolute path"', () => {
    const e = checkArgs('local:census', ['--topic', 'housing', '--city', 'testville', '--duties', '/d.json', '--topics', '/t.json', '--codebook', '/c.md', '--out', 'out']).errors;
    expect(e).toEqual(['--city testville: give an absolute path', '--out out: give an absolute path']);
    expect(checkArgs('local:validate', ['--topics', '/t.json', 'full.json']).errors).toEqual(['full.json: give an absolute path']);
  });
  it('a scope is not a path: local:sample prereg --city takes place:<7 digits>', () => {
    expect(checkArgs('local:sample', ['prereg', '--city', 'place:1800001', '--seed', 's', '--codebook', '/c.md', '--out', '/o']).errors).toEqual([]);
  });
  it('--strict true is an error saying --strict takes no value', () => {
    expect(checkArgs('local:validate', ['--topics', '/t.json', '--strict', 'true', '--roster', '/r', '--store', '/s', '/f.json']).errors).toEqual(['--strict takes no value (drop "true")']);
  });
});

