import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';

const root = 'dist';
const workerPath = join(root, 'sw.js');
const hash = createHash('sha256');

async function hashDirectory(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name, 'en'));
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await hashDirectory(path);
    } else if (entry.isFile() && path !== workerPath) {
      hash.update(relative(root, path));
      hash.update('\0');
      hash.update(await readFile(path));
      hash.update('\0');
    }
  }
}

await hashDirectory(root);
const worker = await readFile(workerPath, 'utf8');
const marker = 'const CACHE = "rovgo-v31-pwa";';
if (!worker.includes(marker)) throw new Error('Service worker cache marker not found');
const version = hash.update(worker).digest('hex').slice(0, 20);
await writeFile(workerPath, worker.replace(marker, `const CACHE = "rovgo-v31-pwa-${version}";`));
