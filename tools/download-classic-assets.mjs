#!/usr/bin/env node
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(here, '..');
const manifestPath = path.join(projectRoot, 'assets/classic/media-manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const assets = [
  ...(manifest.music || []),
  ...(manifest.sounds || []),
  ...(manifest.sprites || []),
  ...(manifest.map?.tileset?.image ? [{ id: 'pandemic-tilesheet', sourceUrl: manifest.map.tileset.image, localPath: 'assets/classic/media/pandemic-tilesheet.png' }] : [])
];
const force = process.argv.includes('--force');
let ok = 0, skipped = 0, failed = 0;
for (const asset of assets) {
  if (!asset.sourceUrl || !asset.localPath) continue;
  const destination = path.resolve(projectRoot, asset.localPath);
  if (!destination.startsWith(projectRoot + path.sep)) throw new Error(`Unsafe output path: ${asset.localPath}`);
  if (!force) {
    try { if ((await stat(destination)).size > 0) { console.log(`SKIP ${asset.id}: already exists`); skipped++; continue; } } catch {}
  }
  await mkdir(path.dirname(destination), { recursive: true });
  try {
    const response = await fetch(asset.sourceUrl, { redirect: 'follow' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length < 128) throw new Error(`unexpectedly small response (${bytes.length} bytes)`);
    await writeFile(destination, bytes);
    console.log(`OK   ${asset.id}: ${bytes.length.toLocaleString('en-US')} bytes`);
    ok++;
  } catch (error) {
    console.error(`FAIL ${asset.id}: ${error instanceof Error ? error.message : String(error)}`);
    failed++;
  }
}
console.log(`\nDownloaded: ${ok}; existing: ${skipped}; failed: ${failed}`);
if (failed) process.exitCode = 1;
