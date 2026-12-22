import { readFile, writeFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import { webcrypto } from 'node:crypto';
import process from 'node:process';

const ITERATIONS = 600_000;
const KEY_LENGTH = 256;
const LETTER_PATH = new URL('../private/letter.md', import.meta.url);
const OUTPUT_PATH = new URL('../public/letter.enc.json', import.meta.url);

const password = process.env.LETTER_PASSWORD;
if (!password) {
  throw new Error('LETTER_PASSWORD is missing from .env.local.');
}

const letter = await readFile(LETTER_PATH, 'utf8');
const salt = webcrypto.getRandomValues(new Uint8Array(16));
const iv = webcrypto.getRandomValues(new Uint8Array(12));
const keyMaterial = await webcrypto.subtle.importKey(
  'raw',
  new TextEncoder().encode(password),
  'PBKDF2',
  false,
  ['deriveKey'],
);
const key = await webcrypto.subtle.deriveKey(
  { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
  keyMaterial,
  { name: 'AES-GCM', length: KEY_LENGTH },
  false,
  ['encrypt'],
);
const encrypted = await webcrypto.subtle.encrypt(
  { name: 'AES-GCM', iv },
  key,
  new TextEncoder().encode(letter),
);

await writeFile(
  OUTPUT_PATH,
  `${JSON.stringify({ salt: encodeBase64(salt), iv: encodeBase64(iv), data: encodeBase64(new Uint8Array(encrypted)) }, null, 2)}\n`,
);

function encodeBase64(bytes) {
  return Buffer.from(bytes).toString('base64');
}
