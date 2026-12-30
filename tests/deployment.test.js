import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { it } from 'node:test';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

it('versions the deployed service worker whenever built content changes', () => {
  const directory = mkdtempSync(join(tmpdir(), 'rovgo-deploy-test-'));
  try {
    const dist = join(directory, 'dist');
    mkdirSync(dist);
    const worker = readFileSync(join(root, 'sw.js'), 'utf8');
    const run = (content) => {
      writeFileSync(join(dist, 'sw.js'), worker);
      writeFileSync(join(dist, 'index.html'), content);
      execFileSync(process.execPath, [join(root, 'scripts/stamp-service-worker.js')], { cwd: directory });
      return readFileSync(join(dist, 'sw.js'), 'utf8');
    };
    const first = run('first');
    assert.match(first, /rovgo-v31-pwa-[0-9a-f]{20}/);
    assert.equal(run('first'), first);
    assert.notEqual(run('second'), first);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
