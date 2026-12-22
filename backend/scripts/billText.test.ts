import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { it } from 'vitest';

// The bill-text command's own tests (Python): a folder store and a local web server, no database, no outside site.
it('bill_text.py: its Python tests pass', () => {
  execFileSync('python3', ['-I', '-W', 'ignore', join(dirname(fileURLToPath(import.meta.url)), 'test_bill_text.py')], { stdio: 'pipe' });
}, 60_000);
