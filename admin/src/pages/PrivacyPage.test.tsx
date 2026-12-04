// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import PrivacyPage from './PrivacyPage';
import { cleanup, mount, text } from './signup/testkit';

afterEach(async () => { await cleanup(); });

const DELETION_COPY =
  'You can delete your account from your profile page. Deletion is immediate and cannot be undone. ' +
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
});
