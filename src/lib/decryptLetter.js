const ITERATIONS = 600_000;
const KEY_LENGTH = 256;

export async function decryptLetter(encryptedData, password) {
  try {
    const salt = decodeBase64(encryptedData.salt);
    const iv = decodeBase64(encryptedData.iv);
    const data = decodeBase64(encryptedData.data);
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveKey'],
    );
    const key = await crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
      keyMaterial,
      { name: 'AES-GCM', length: KEY_LENGTH },
      false,
      ['decrypt'],
    );
    const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
    return new TextDecoder().decode(plaintext);
  } catch {
    throw new Error('Unable to decrypt the letter. Check your password and try again.');
  }
}

function decodeBase64(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
