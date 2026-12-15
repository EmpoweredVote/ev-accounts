// The Ellettsville names.json and the terms it states for the stand-in run, as the tests read them.
import names from '../../../../../data/local-record/ellettsville-in/names.json' with { type: 'json' };
import type { NameFile, TermSpan } from '../../names.js';

export const NAMES = names as unknown as NameFile;
export const TERMS: TermSpan[] = names.members.map((m) => ({ politicianId: m.politicianId!, start: m.termStart, end: m.termEnd }));
