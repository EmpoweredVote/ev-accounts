import { describe, expect, it } from 'vitest';
import { menuLike } from './menuText.js';

// Real rows of the Season 3 draft (DE-256, 2026-12-26).
const MENUS = [
  "Rep. Alma Adams Statement on Today's Joint Session of Congress | Congresswoman Alma Adams Skip to main content About Me Our District Financial Disclosures Committees and Caucuses Connect With Me",
  'Contact Contribute Now Bill Stephens for Judge Contribute Now Home About Issues News Contact Contribute Now',
  "Fulcher Backs Bill for Veterans' Gun Rights - U.S. Congressman Russ Fulcher Subscribe For Newsletter Updates! $ About Biography Idaho's First District Committee and Caucus Memberships Official Photos Contact",
  'Senator Mike Moore – Newsroom – Moore Urges National Action to Prevent Gun Violence Meet Mike Legislation Services The District COVID-19 Newsroom Contact Menu State House, Room 109B Boston, MA',
  'Senator Paul W. Mark Skip to Content October 30, 2026 | 51&deg;F The 194th General Court of the Commonwealth of Massachusetts MyLegislature MyLegislature Sign in with MyLegislature Account * Indicates required fields',
];
const REAL = [
  'We had a free and fair election and I will vote to certify the results of the Electoral College because that is my duty under the Constitution.',
  'House roll call 102 (2025), H R 22, On Passage: Jack (GA) voted Yea.',
  // A sponsor list repeats one word ("District"), and is the person's act.
  '102) Nancy DeBoer (District 86) Jay DeBoyer (District 63) Pauline Wendzel (District 39) Rachelle Smit (District 43) Ann Bollin (District 49) Phil Green (District 67)',
  'He met the press at home to talk about the issues, and said the news was about more than his district office.',
  // A long passage that starts in a menu still carries the words themselves.
  `Skip to main content ${'We must protect the right to vote and I will keep working on it for everyone in our state. '.repeat(4)}`,
];

describe('menuLike', () => {
  it.each(MENUS)('sees a menu: %s', (t) => expect(menuLike(t)).toBe(true));
  it.each(REAL)('keeps real text: %s', (t) => expect(menuLike(t)).toBe(false));
});
