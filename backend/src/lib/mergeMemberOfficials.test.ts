import { describe, it, expect } from 'vitest';
import { mergeMemberOfficials } from './mergeMemberOfficials.js';

/**
 * GET /representatives/me merges two lookups: the stored-jurisdiction lookup (whole-county,
 * state and federal seats) and the location lookup (city, ward and X-layer county districts).
 * A person who comes back from both is shown once. A VACANT SEAT HAS NO PERSON: its id is null,
 * so keying vacant seats on the politician id made every vacant local seat collide with the
 * first vacant seat of the other lookup, and all but one disappeared.
 */
type Row = { id: string | null; office_id: string; office_title: string };

const held = (id: string, office: string): Row => ({ id, office_id: office, office_title: office });
const vacant = (office: string): Row => ({ id: null, office_id: office, office_title: office });

describe('mergeMemberOfficials', () => {
  it('shows a person returned by both lookups once', () => {
    const merged = mergeMemberOfficials(
      [held('p-1', 'sheriff')],
      [held('p-1', 'sheriff'), held('p-2', 'supervisor-1')]
    );
    expect(merged.map((r) => r.office_id)).toEqual(['sheriff', 'supervisor-1']);
  });

  it('keeps a vacant local seat when the other lookup also returned a vacant seat', () => {
    const merged = mergeMemberOfficials(
      [vacant('county-assessor')],
      [vacant('supervisor-3'), held('p-9', 'mayor')]
    );
    expect(merged.map((r) => r.office_id)).toEqual(['county-assessor', 'supervisor-3', 'mayor']);
  });

  it('still shows one vacant seat once when both lookups return it', () => {
    const merged = mergeMemberOfficials([vacant('supervisor-3')], [vacant('supervisor-3')]);
    expect(merged).toHaveLength(1);
  });
});
