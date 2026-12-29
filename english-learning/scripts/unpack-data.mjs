import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Course pack lives in this repo: 5 levels x 15 lessons, brotli-compressed JSON.
// data-pack/part1..part6.b64 are base64 chunks of the .br pack, joined and checked here.
const PACK_SHA256 =
  '77578041b98925b0d45ec702bec3b49721be265b82fed3044f3cab21c124eb91';
const PARTS = [
  'part1.b64',
  'part2.b64',
  'part3.b64',
  'part4.b64',
  'part5.b64',
  'part6.b64',
];

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outFile = join(root, 'src', 'data', 'courses.json');
const packDir = join(root, 'data-pack');

if (existsSync(outFile)) {
  console.log('courses.json already exists, skipping unpack.');
  process.exit(0);
}

function loadPack() {
  if (existsSync(join(packDir, 'courses.br'))) {
    return readFileSync(join(packDir, 'courses.br'));
  }
  const missing = PARTS.filter((p) => !existsSync(join(packDir, p)));
  if (missing.length > 0) {
    throw new Error(`course pack is missing: ${missing.join(', ')} in ${packDir}`);
  }
  const b64 = PARTS.map((p) => readFileSync(join(packDir, p), 'utf8').replace(/\s+/g, '')).join('');
  return Buffer.from(b64, 'base64');
}

const buffer = loadPack();
const sha = createHash('sha256').update(buffer).digest('hex');
if (sha !== PACK_SHA256) throw new Error(`course pack checksum mismatch: ${sha}`);

let json;
try {
  json = brotliDecompressSync(buffer).toString('utf8');
} catch {
  json = gunzipSync(buffer).toString('utf8');
}
JSON.parse(json);

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, json, 'utf8');
console.log('courses.json written:', json.length, 'bytes');
