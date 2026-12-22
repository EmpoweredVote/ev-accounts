/**
 * officeholderProfiles — who recently took office and still has an empty profile.
 *
 * Seating someone (essentials.office_terms) and filling in their profile (photo, contact details) are separate jobs,
 * and nothing connected them: on 2026-12-22, 428 of the 469 people new to a seat since 2026-11-01 had an incomplete
 * profile, 376 of them with no photo. The QA bot cannot see this; it only asks whether the right person is shown. The process is the skill
 * `.claude/skills/complete-officeholder-profile`; the worklist is `npm run officeholder-profiles`; job-health sends one
 * summary line on Mondays (rule (m)).
 *
 * WHO COUNTS. Someone in office today, in a seat they did not already hold, who took office in the window. A second
 * term row for the same person on the same seat is a re-election, not a newcomer. The date is term_start, never the day
 * the row was entered: counting entry dates returned 2,482 people for a window that holds 469, most of them
 * long-serving members we had only just typed in. A newcomer whose start date we do not know is therefore not listed.
 *
 * "Nothing published yet" is an answer: record it in data/officeholder-profiles/follow-up.json with a recheck date,
 * and the person leaves the list until that day.
 */
import { readFileSync } from 'node:fs';
import { HAS_RENDERABLE_PHOTO_SQL } from './photoCoverage.js';

/** Fix the name first, the profile within a week. */
export const PROFILE_GRACE_DAYS = 7;
export const PROFILE_WINDOW_DAYS = 60;

export type ProfilePart = 'photo' | 'contact';

export interface ProfileGap {
  politician_id: string;
  full_name: string;
  state: string;
  district_type: string;
  office: string;
  since: string;
  has_photo: boolean;
  has_contact: boolean;
}

export interface FollowUp {
  politician_id: string;
  name: string;
  missing: ProfilePart[];
  why: string;
  checked: string;
  recheck: string;
}

export interface Queryable {
  query<T>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

/** $1 = took office on or after, $2 = on or before. */
export const NEW_OFFICEHOLDER_SQL = `
  WITH newcomers AS (
    SELECT DISTINCT ON (t.politician_id)
           t.politician_id, t.office_id, t.term_start AS since
      FROM essentials.office_terms t
     WHERE t.politician_id IS NOT NULL
       AND t.term_start <= CURRENT_DATE -- @term-start-ok: an undated term is a long-held seat we backfilled, not a newcomer
       AND (t.term_end IS NULL OR t.term_end >= CURRENT_DATE)
       AND NOT EXISTS (SELECT 1 FROM essentials.office_terms t0
                        WHERE t0.office_id = t.office_id AND t0.politician_id = t.politician_id AND t0.id <> t.id)
     ORDER BY t.politician_id, since DESC
  )
  SELECT p.id AS politician_id, p.full_name, lower(coalesce(d.state, 'us')) AS state, d.district_type,
         concat_ws(', ', coalesce(c.name_formal, c.name), o.title, nullif(d.label, '')) AS office,
         n.since::text AS since,
         bool_or(${HAS_RENDERABLE_PHOTO_SQL}) AS has_photo,
         (EXISTS (SELECT 1 FROM essentials.politician_contacts pc WHERE pc.politician_id = p.id
                    AND coalesce(nullif(pc.phone, ''), nullif(pc.email, ''), nullif(pc.website_url, '')) IS NOT NULL)
          OR coalesce(cardinality(p.urls), 0) > 0 OR coalesce(cardinality(p.email_addresses), 0) > 0
          OR nullif(p.web_form_url, '') IS NOT NULL) AS has_contact
    FROM newcomers n
    JOIN essentials.politicians p ON p.id = n.politician_id AND p.is_active
    JOIN essentials.offices o ON o.id = n.office_id
    JOIN essentials.districts d ON d.id = o.district_id
    LEFT JOIN essentials.chambers c ON c.id = o.chamber_id
    LEFT JOIN essentials.politician_images img ON img.politician_id = p.id
   WHERE n.since BETWEEN $1::date AND $2::date
   GROUP BY p.id, d.state, d.district_type, d.label, c.name_formal, c.name, o.title, n.since
   ORDER BY state, d.district_type, p.full_name`;

const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export const daysBefore = (now: Date, days: number) => isoDay(new Date(now.getTime() - days * 86_400_000));

export async function readNewOfficeholders(db: Queryable, from: string, to: string): Promise<ProfileGap[]> {
  return (await db.query<ProfileGap>(NEW_OFFICEHOLDER_SQL, [from, to])).rows;
}

/** What a person still lacks, less anything recorded as "not published yet" whose recheck day has not come. */
export function missingParts(p: ProfileGap, followUps: FollowUp[], today: string): ProfilePart[] {
  const waived = new Set(followUps.filter((f) => f.politician_id === p.politician_id && f.recheck > today).flatMap((f) => f.missing));
  const missing: ProfilePart[] = [];
  if (!p.has_photo) missing.push('photo');
  if (!p.has_contact) missing.push('contact');
  return missing.filter((m) => !waived.has(m));
}

/** The Monday line, or null when there is nothing to do. One line however many people: January seats hundreds. */
export function profileGapSummary(people: ProfileGap[], followUps: FollowUp[], today: string): string | null {
  const gaps = people.map((p) => ({ p, missing: missingParts(p, followUps, today) })).filter((g) => g.missing.length > 0);
  if (gaps.length === 0) return null;
  const count = (part: ProfilePart) => gaps.filter((g) => g.missing.includes(part)).length;
  const byState = new Map<string, number>();
  for (const g of gaps) byState.set(g.p.state, (byState.get(g.p.state) ?? 0) + 1);
  const top = [...byState].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const states = top.slice(0, 5).map(([s, n]) => `${s.toUpperCase()} ${n}`).join(', ') + (top.length > 5 ? `, ${top.length - 5} more` : '');
  const one = gaps.length === 1;
  return (
    `${gaps.length} ${one ? 'person' : 'people'} who took office in the last ${PROFILE_WINDOW_DAYS} days still ${one ? 'has' : 'have'} an incomplete profile ` +
    `(${count('photo')} without a photo, ${count('contact')} without contact details; ${states}). ` +
    'To fix: run /complete-officeholder-profile; the list is `npm run officeholder-profiles`'
  );
}

export function loadFollowUps(): FollowUp[] {
  return JSON.parse(readFileSync(new URL('../../data/officeholder-profiles/follow-up.json', import.meta.url), 'utf8')) as FollowUp[];
}
