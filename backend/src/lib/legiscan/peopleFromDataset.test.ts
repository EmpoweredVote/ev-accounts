/** The weekly job reads a session's people from the dataset it already holds, not from getSessionPeople (2026-12-17). */
import AdmZip from 'adm-zip';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const legiscanQuery = vi.fn();
vi.mock('../db.js', () => ({ pool: { query: vi.fn(async () => ({ rows: [] })) } }));
vi.mock('./client.js', () => ({ legiscanQuery: (...a: unknown[]) => legiscanQuery(...a) }));

const { readDatasetZip, buildLegislatorBridge } = await import('./importer.js');

function zip(withPeople: boolean): Buffer {
  const z = new AdmZip();
  z.addFile('UT/2026_General/bill/HB1.json', Buffer.from(JSON.stringify({ bill: { bill_id: 1 } })));
  if (withPeople) {
    z.addFile('UT/2026_General/people/a.json', Buffer.from(JSON.stringify({ person: { people_id: 11, name: 'A', role: 'Rep' } })));
    z.addFile('UT/2026_General/people/b.json', Buffer.from(JSON.stringify({ person: { people_id: 12, name: 'B', role: 'Sen' } })));
  }
  return z.toBuffer();
}

beforeEach(() => {
  legiscanQuery.mockReset().mockResolvedValue({ sessionpeople: { people: [{ people_id: 99, name: 'Z' }] } });
});

describe('people from the dataset', () => {
  it('readPeople returns the people files, and bills are still indexed', async () => {
    const r = await readDatasetZip(zip(true));
    expect(r.readPeople!().map((p) => p.people_id).sort()).toEqual([11, 12]);
    expect(r.billIds).toEqual([1]);
  });

  it('the bridge uses them and asks LegiScan nothing', async () => {
    const r = await readDatasetZip(zip(true));
    const { people } = await buildLegislatorBridge('k', 2214, 'UT', true, r);
    expect(people.map((p) => p.people_id).sort()).toEqual([11, 12]);
    expect(legiscanQuery).not.toHaveBeenCalled();
  });

  it('control: a dataset with no people files falls back to getSessionPeople', async () => {
    const r = await readDatasetZip(zip(false));
    const { people } = await buildLegislatorBridge('k', 2214, 'UT', true, r);
    expect(people.map((p) => p.people_id)).toEqual([99]);
    expect(legiscanQuery).toHaveBeenCalledWith('k', 'getSessionPeople', { id: '2214' });
  });
});
