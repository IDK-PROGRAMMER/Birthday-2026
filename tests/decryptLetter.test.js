import { webcrypto } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { expect, test } from 'vitest';
import { decryptLetter } from '../src/lib/decryptLetter';

const DUMMY_PASSWORD = 'DummyPassword123';
const DUMMY_LETTER = 'Dummy letter text 🌻 नमस्ते';

async function encryptDummyLetter(password = DUMMY_PASSWORD) {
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
    { name: 'PBKDF2', salt, iterations: 600_000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt'],
  );
  const data = await webcrypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(DUMMY_LETTER),
  );

  return {
    salt: Buffer.from(salt).toString('base64'),
    iv: Buffer.from(iv).toString('base64'),
    data: Buffer.from(data).toString('base64'),
  };
}

test('decrypts with the right password', async () => {
  const encryptedData = await encryptDummyLetter();

  await expect(decryptLetter(encryptedData, DUMMY_PASSWORD)).resolves.toBe(DUMMY_LETTER);
});

test('rejects a wrong password with a clear error', async () => {
  const encryptedData = await encryptDummyLetter();

  await expect(decryptLetter(encryptedData, 'wrong password')).rejects.toThrow(
    'Unable to decrypt the letter. Check your password and try again.',
  );
});

test('password matching is case sensitive', async () => {
  const encryptedData = await encryptDummyLetter();

  await expect(decryptLetter(encryptedData, DUMMY_PASSWORD.toLowerCase())).rejects.toThrow(
    'Unable to decrypt the letter. Check your password and try again.',
  );
});
