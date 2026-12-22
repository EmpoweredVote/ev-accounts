import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { it } from 'vitest';

// The bill-text command's own tests (Python): a folder store and a local web server, no database, no outside site.
it.each(['test_bill_text.py', 'test_bill_text_import.py'])('%s passes', (file) => {
  execFileSync('python3', ['-I', '-W', 'ignore', join(dirname(fileURLToPath(import.meta.url)), file)], { stdio: 'pipe' });
}, 60_000);
