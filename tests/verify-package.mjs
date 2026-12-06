#!/usr/bin/env node
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = async (p) => JSON.parse(await readFile(path.join(root, p), 'utf8'));
const source = await readJson('reference/pandemic-io-original.json');
const media = await readJson('assets/classic/media-manifest.json');
const scriptIndex = await readJson('assets/classic/legacy-script-index.json');
const assert = (ok, message) => { if (!ok) throw new Error(message); };
assert(source.title === 'Pandemic.io', 'classic source title missing');
assert(media.map.width === 61 && media.map.height === 57, 'classic map dimensions do not match');
assert(media.map.layers.length === 5, 'expected five original map layers');
assert(media.music.length === 1, 'expected one original soundtrack entry');
assert(media.sounds.some(s => s.id === 'cough') && media.sounds.some(s => s.id === 'sneeze') && media.sounds.some(s => s.id === 'vomit'), 'expected symptom cues');
assert(scriptIndex.length === 54, 'expected 54 legacy script index entries');
assert(media.sounds.length === 3, 'expected exactly the selected symptom audio cues in the runtime manifest');
console.log('Pandemic.io package check passed');
console.log(`Map ${media.map.width}x${media.map.height}; ${media.map.layers.length} layers; ${scriptIndex.length} script index entries; ${media.sprites.length} sprite references; ${media.music.length} music item; ${media.sounds.length} symptom cues.`);
