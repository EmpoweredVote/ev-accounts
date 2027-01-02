/**
 * saveFromOwnBrowser.test.ts: save-from-own-browser.sh with a stand-in browser (fake `osascript` and `open` on the PATH).
 * On 2027-01-01 four aol.com addresses were counted as saved articles; each file held the front page. A PDF was saved as .html.
 * macOS only, like the script.
 */
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), 'save-from-own-browser.sh');

/** Runs the script for `url`; the stand-in browser ends at `landed` and saves `body`. */
function save(url: string, landed: string, body: string) {
  const dir = mkdtempSync(join(tmpdir(), 'own-browser-')), bin = join(dir, 'bin'), out = join(dir, 'out');
  mkdirSync(bin); mkdirSync(out);
  writeFileSync(join(dir, 'body'), body);
  const fake = (name: string, text: string) => { writeFileSync(join(bin, name), `#!/bin/sh\n${text}\n`); chmodSync(join(bin, name), 0o755); };
  fake('open', 'exit 0');
  fake('timeout', 'shift; exec "$@"');
  fake('pdftotext', 'for a; do last=$a; done; echo "policy text" > "$last"');
  fake('osascript', `if [ "$1" = "-e" ]; then echo "1, 2"; else cat > /dev/null; cp '${join(dir, 'body')}' "$2"; echo 'A title | ${landed}'; fi`);
  const r = spawnSync('zsh', [script, out, url], { encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, WAIT: '0' } });
  return { status: r.status, said: r.stdout + r.stderr, files: readdirSync(out).map((f) => f.replace(/^.*\./, '')).sort(), out };
}
const page = `<html><body><p>${'The council voted on the ordinance. '.repeat(20)}</p></body></html>`;

describe.skipIf(process.platform !== 'darwin' || !existsSync('/bin/zsh'))('save-from-own-browser.sh', () => {
  it('saves a page and its text', () => {
    const r = save('https://news.example.com/a/story.html', 'https://www.example.com/a/story.html', page);
    expect(r.said).toContain('voted on the ordinance');
    expect([r.status, r.files]).toEqual([0, ['html', 'txt']]);
  });
  it('refuses an article address that landed on the front page, and leaves no file', () => {
    const r = save('https://www.example.com/a/story.html', 'https://www.example.com/?err=404&err_url=x', page);
    expect(r.said).toContain('FRONT PAGE');
    expect([r.status, r.files]).toEqual([2, []]);
  });
  it('accepts a front page that was asked for', () => {
    expect(save('https://example.com', 'https://www.example.com/', page).status).toBe(0);
    expect(save('https://example.com/?lang=en', 'https://example.com/', page).status).toBe(0);
  });
  it('keeps a PDF as a PDF and writes its text', () => {
    const r = save('https://policy.example.org/IIB.pdf', 'https://policy.example.org/IIB.pdf', '%PDF-1.7 binary');
    expect([r.status, r.files]).toEqual([0, ['pdf', 'txt']]);
  });
  it('still stops at a human check', () => {
    expect(save('https://example.com/x', 'https://example.com/x', '<p>Just a moment</p>').status).toBe(3);
  });
});
