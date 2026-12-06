import { describe, it, expect, vi, beforeAll, beforeEach, afterAll } from 'vitest';

const fetchMock = vi.fn();
let sendEmail: typeof import('./emailService.js').sendEmail;

beforeAll(async () => {
  vi.stubEnv('RESEND_API_KEY', 'test-key');
  vi.stubGlobal('fetch', fetchMock);
  ({ sendEmail } = await import('./emailService.js'));
});
afterAll(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
beforeEach(() => { fetchMock.mockReset(); fetchMock.mockResolvedValue(new Response('{}', { status: 200 })); });

function sentBody(): Record<string, unknown> {
  return JSON.parse(fetchMock.mock.calls[0][1].body as string);
}

describe('sendEmail', () => {
  it('sends reply_to and text when given', async () => {
    expect(await sendEmail({ to: 'a@b.co', subject: 's', html: '<p>h</p>', text: 'hi', replyTo: 'info@empowered.vote' })).toBe(true);
    const body = sentBody();
    expect(body.reply_to).toBe('info@empowered.vote');
    expect(body.text).toBe('hi');
    expect(body.from).toBe('Empowered Vote <noreply@empowered.vote>');
  });
  it('omits reply_to and text when not given (other callers unchanged)', async () => {
    await sendEmail({ to: 'a@b.co', subject: 's', html: '<p>h</p>' });
    const body = sentBody();
    expect('reply_to' in body).toBe(false);
    expect('text' in body).toBe(false);
  });
});
