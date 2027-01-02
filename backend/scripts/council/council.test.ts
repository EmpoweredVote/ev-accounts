import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { it } from 'vitest';

it('the council command passes its own tests (saved samples, no outside site)', () => {
  execFileSync('python3', ['-I', '-W', 'ignore', join(fileURLToPath(new URL('.', import.meta.url)), 'test_council.py')], { stdio: 'pipe' });
}, 120_000);
