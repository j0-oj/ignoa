#!/usr/bin/env node
// Copies an approved art pack (1× PNGs + manifest) into the web app.
// Usage: node scripts/import-art.mjs <path-to-pack>   (pack contains manifest.json and png/1x/)
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const src = resolve(process.argv[2] ?? '');
const out = resolve('apps/web/public/art');
const manifest = JSON.parse(readFileSync(join(src, 'manifest.json'), 'utf8'));
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(src, 'png/1x'), out, { recursive: true });
const sprites = {};
for (const [name, s] of Object.entries(manifest.sprites)) {
  sprites[name] = { file: s.file1x.replace(/^png\/1x\//, ''), w: s.width, h: s.height, ax: s.anchor?.[0] ?? 0, ay: s.anchor?.[1] ?? 0 };
}
writeFileSync(join(out, 'sprites.json'), JSON.stringify({ source: manifest.project ?? 'art pack', battleLayout: manifest.battleLayout, mapPins: manifest.mapPins, farmerWalk: manifest.farmerWalk, skinTones: manifest.skinTones, noticeAlertOffset: manifest.noticeAlertOffset, sprites }, null, 1));
console.log(`Imported ${Object.keys(sprites).length} sprites into apps/web/public/art`);
