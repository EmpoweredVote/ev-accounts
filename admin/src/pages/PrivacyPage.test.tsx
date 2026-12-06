// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import PrivacyPage from './PrivacyPage';
import { cleanup, mount, text } from './signup/testkit';

afterEach(async () => { await cleanup(); });

const DELETION_COPY =
  'Deletion cannot be undone. ' +
  'We erase your public name, sign-in details and private details. ' +
  'To stop anyone taking your public name, we keep a scrambled code made from it for 90 days. ' +
  'The code cannot be turned back into the name. ' +
  'Debate records you took part in stay, shown as "Deleted member".';

describe('PrivacyPage', () => {
  it('states how account deletion works in section 6 (Data Retention)', async () => {
    const m = await mount(<PrivacyPage />);
    const paragraphs = Array.from(m.container.querySelectorAll('p')).map((p) => p.textContent);
    expect(paragraphs).toContain(DELETION_COPY);
    expect(text(m)).toContain('6. Data Retention');
  });

  it('says self-deletion is immediate and keeps 30 days only for email requests', async () => {
    const m = await mount(<PrivacyPage />);
    const t = text(m).replace(/\s+/g, ' ');
    expect(t).toContain('When you delete your account from your profile page, the deletion happens at once.');
    expect(t).toContain('If you ask us by email to delete it instead, we will do so within 30 days.');
    expect(t).not.toContain('we will remove your personal data within 30 days');
    expect(t).toContain('Delete your account yourself, at any time, from your profile page.');
  });
});
