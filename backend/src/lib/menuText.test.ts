import { describe, expect, it } from 'vitest';
import { menuLike } from './menuText.js';

// Real rows of the Season 3 draft (DE-256, 2026-12-26).
const MENUS = [
  "Rep. Alma Adams Statement on Today's Joint Session of Congress | Congresswoman Alma Adams Skip to main content About Me Our District Financial Disclosures Committees and Caucuses Connect With Me",
  'Contact Contribute Now Bill Stephens for Judge Contribute Now Home About Issues News Contact Contribute Now',
  "Fulcher Backs Bill for Veterans' Gun Rights - U.S. Congressman Russ Fulcher Subscribe For Newsletter Updates! $ About Biography Idaho's First District Committee and Caucus Memberships Official Photos Contact",
  'Senator Mike Moore – Newsroom – Moore Urges National Action to Prevent Gun Violence Meet Mike Legislation Services The District COVID-19 Newsroom Contact Menu State House, Room 109B Boston, MA',
  'Senator Paul W. Mark Skip to Content October 30, 2026 | 51&deg;F The 194th General Court of the Commonwealth of Massachusetts MyLegislature MyLegislature Sign in with MyLegislature Account * Indicates required fields',
  // The shapes healthcare step 39 found (2027-01-01): 145 such quotes, and the rule above saw none of them.
  'Liz Example | Baltimore Sun Election Guide 2018 VOTER GUIDE 2018 Maryland election results Governor Attorney General Baltimore County Executive Maryland Voter Guide 2018 House of Delegates District 12',
  'Register To Vote Where do I vote Absentee Ballots Election Schedule Facebook X Instagram Paid for by Friends of Liz Example © All Rights Reserved Site design by IKJWeb',
  'Paid for and Authorized by Liz Example for Nevada 5921 Grey Goose St, Las Vegas, NV 89081 www.example.com (725) 555-0146 Privacy Policy and Terms of Use .',
  'District Megan Example 5th District Liz Example 6th District Dr. Ann Example 7th District Tess Example 8th District Rex Example Mayor 562-555-0101 Send Email Mary',
  'to content Contact Us Subscribe Donate Politics Elections Economy Education Health Health Care Reproductive Rights Infrastructure features More Puzzles Recipes Issue Areas Politics Elections',
  'Governor signs health law - CBS Detroit Latest U.S. Cuba Strikes Finland Bunkers World Politics Entertainment HealthWatch MoneyWatch Crime Space Sports Brand Studio The',
];
const REAL = [
  'We had a free and fair election and I will vote to certify the results of the Electoral College because that is my duty under the Constitution.',
  'House roll call 102 (2025), H R 22, On Passage: Jack (GA) voted Yea.',
  // A sponsor list repeats one word ("District"), and is the person's act.
  '102) Nancy DeBoer (District 86) Jay DeBoyer (District 63) Pauline Wendzel (District 39) Rachelle Smit (District 43) Ann Bollin (District 49) Phil Green (District 67)',
  'He met the press at home to talk about the issues, and said the news was about more than his district office.',
  // Signatures, signer lists, roll calls and sponsor lists are the person's act, also with a phone number beside them.
  '08/28/24 Page 20 of 23 21 LIZ EXAMPLE Attorney General of Iowa /s/ Eric H. Example Eric H. Example Solicitor General 1305 E. Walnut Street Des Moines, Iowa 50319 Phone: (515)',
  'LIZ EXAMPLE',
  'records Person Name Vote Councilwoman Zendejas Yes Councilwoman Allen Yes Councilwoman Price Absent Councilman Supernaw Yes Councilwoman Mungo Yes Vice Mayor Richardson Yes',
  'State Senate District 3 Dru Example Senate District 5 Troy Example State Senate District 6 Angus Example State Senate 12 Sharon Example State Senate District 16 Brandon',
  "Zerwas ; Albright ; Kiel ; Demuth ; Pierson ; McDonald ; Daudt ; Neu ; Erickson ; Robbins ; O'Driscoll ; Heintzeman ; Urdahl ; Torkelson ; Dettmer ;",
  'Rep. Kiley, Kevin [CA-3], Rep. Bacon, Don [NE-2], Rep. Goodlander, Maggie [NH-2], Rep. Ross, Deborah K. [NC-2], Rep. Lawler, Michael [NY-17]',
  // The person's own words beside a footer or a menu.
  'New Jersey, Connecticut, and New York. Massachusetts should consider similar restrictions. Powered by RUN! website builder Paid for by the Committee to Elect Liz Example',
  'Local Control Get Involved How to Vote News For Constituents Donate Voting Rights Posted on April 1, 2019 by Liz Example Campaign I’m fighting for a Texas in which everyone’s voice',
  "Pa. AG Example: 'Insurers Must Keep Covering Sick People' - CBS Pittsburgh Latest U.S. Cuba Strikes World Politics Entertainment HealthWatch MoneyWatch Crime Space Sports Brand",
  'expand coverage for programs like Medicaid, and cap the cost of insulin. Education A product of public schools, she will fund health, education and housing. Donate',
  // A long passage that starts in a menu still carries the words themselves.
  `Skip to main content ${'We must protect the right to vote and I will keep working on it for everyone in our state. '.repeat(4)}`,
];

describe('menuLike', () => {
  it.each(MENUS)('sees a menu: %s', (t) => expect(menuLike(t)).toBe(true));
  it.each(REAL)('keeps real text: %s', (t) => expect(menuLike(t)).toBe(false));
});
