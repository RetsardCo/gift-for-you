/**
 * Web Crypto utilities shared across Cloudflare Workers and Node.js 22+.
 * Uses standard Web Crypto API (crypto.subtle + crypto.getRandomValues) exclusively.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Generates an unpredictable URL-safe public ID with at least 128 bits of entropy (16 bytes -> 22 chars).
 */
export function generatePublicId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

/**
 * Generates a high-entropy owner secret with 256 bits of cryptographic randomness (32 bytes -> 43 chars).
 */
export function generateOwnerSecret(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

/**
 * Generates a random UUID v4 / unique entity ID.
 */
export function generateEntityId(): string {
  return crypto.randomUUID();
}

/**
 * Constant-time string/byte comparison to prevent timing side-channels.
 */
export function timingSafeEqualStr(a: string, b: string): boolean {
  const aBytes = textEncoder.encode(a);
  const bBytes = textEncoder.encode(b);
  if (aBytes.length !== bBytes.length) return false;
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= aBytes[i] ^ bBytes[i];
  }
  return diff === 0;
}

/**
 * Computes HMAC-SHA256 keyed hash of an owner secret using the server's pepper.
 */
export async function hashOwnerSecret(ownerSecret: string, pepper: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(pepper),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, textEncoder.encode(ownerSecret));
  return bytesToHex(new Uint8Array(sig));
}

export async function verifyOwnerSecret(
  ownerSecret: string,
  storedHash: string,
  pepper: string
): Promise<boolean> {
  if (!ownerSecret || !storedHash) return false;
  const computed = await hashOwnerSecret(ownerSecret, pepper);
  return timingSafeEqualStr(computed, storedHash);
}

export interface OwnerSessionPayload {
  scope: 'gift' | 'inbox';
  publicId: string;
  exp: number;
  nonce: string;
}

/**
 * Signs a short-lived owner session token using HMAC-SHA256.
 */
export async function createSignedSessionToken(
  scope: 'gift' | 'inbox',
  publicId: string,
  pepper: string,
  ttlSeconds: number = 3600
): Promise<string> {
  const nonceBytes = new Uint8Array(12);
  crypto.getRandomValues(nonceBytes);
  const payload: OwnerSessionPayload = {
    scope,
    publicId,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    nonce: bytesToBase64Url(nonceBytes),
  };
  const payloadB64 = bytesToBase64Url(textEncoder.encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(`session:${pepper}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, textEncoder.encode(payloadB64));
  return `${payloadB64}.${bytesToBase64Url(new Uint8Array(sig))}`;
}

export async function verifySignedSessionToken(
  token: string,
  pepper: string
): Promise<OwnerSessionPayload | null> {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;

  try {
    const key = await crypto.subtle.importKey(
      'raw',
      textEncoder.encode(`session:${pepper}`),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const expectedSig = await crypto.subtle.sign('HMAC', key, textEncoder.encode(payloadB64));
    const expectedB64 = bytesToBase64Url(new Uint8Array(expectedSig));
    if (!timingSafeEqualStr(sigB64, expectedB64)) return null;

    const payloadJson = textDecoder.decode(base64UrlToBytes(payloadB64));
    const payload = JSON.parse(payloadJson) as OwnerSessionPayload;
    if (
      !payload ||
      (payload.scope !== 'gift' && payload.scope !== 'inbox') ||
      typeof payload.publicId !== 'string' ||
      typeof payload.exp !== 'number'
    ) {
      return null;
    }
    if (Math.floor(Date.now() / 1000) >= payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * Optional defense-in-depth AES-256-GCM envelope encryption using per-gift random DEK
 * wrapped with server KEK (CONTENT_KEK). Uses Web Crypto APIs only.
 */
async function importKek(kekSecret: string): Promise<CryptoKey> {
  const hash = await crypto.subtle.digest('SHA-256', textEncoder.encode(kekSecret));
  return crypto.subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptLetterEnvelope(
  plaintext: string,
  kekSecret: string
): Promise<{ ciphertext: string; wrappedDek: string }> {
  const dekRaw = new Uint8Array(32);
  crypto.getRandomValues(dekRaw);
  const dekKey = await crypto.subtle.importKey('raw', dekRaw, { name: 'AES-GCM' }, false, [
    'encrypt',
  ]);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    dekKey,
    textEncoder.encode(plaintext)
  );

  const kek = await importKek(kekSecret);
  const wrapIv = new Uint8Array(12);
  crypto.getRandomValues(wrapIv);
  const wrapped = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: wrapIv }, kek, dekRaw);

  return {
    ciphertext: `${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(encrypted))}`,
    wrappedDek: `${bytesToBase64Url(wrapIv)}.${bytesToBase64Url(new Uint8Array(wrapped))}`,
  };
}

export async function decryptLetterEnvelope(
  ciphertext: string,
  wrappedDek: string,
  kekSecret: string
): Promise<string> {
  const [wrapIvB64, wrappedB64] = wrappedDek.split('.');
  const [ivB64, dataB64] = ciphertext.split('.');
  if (!wrapIvB64 || !wrappedB64 || !ivB64 || !dataB64) {
    throw new Error('Malformed encrypted payload');
  }
  const kek = await importKek(kekSecret);
  const dekRaw = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64UrlToBytes(wrapIvB64) },
    kek,
    base64UrlToBytes(wrappedB64)
  );
  const dekKey = await crypto.subtle.importKey('raw', dekRaw, { name: 'AES-GCM' }, false, [
    'decrypt',
  ]);
  const plainBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64UrlToBytes(ivB64) },
    dekKey,
    base64UrlToBytes(dataB64)
  );
  return textDecoder.decode(plainBuf);
}

/**
 * Inspects binary file magic bytes to verify safe image or audio content.
 * Strictly rejects SVG, HTML, scripts, XML, ZIP, PDF, ELF, PE executables, and unknown formats.
 */
export function detectSafeMediaSignature(
  bytes: Uint8Array,
  expectedMediaType: 'image' | 'audio'
): { valid: boolean; detectedMime?: string; reason?: string } {
  if (bytes.length < 12) {
    return { valid: false, reason: 'File is too small to be valid media' };
  }

  // First explicitly reject text/markup/script payloads (SVG, HTML, XML, JS)
  const headText = textDecoder
    .decode(bytes.subarray(0, Math.min(256, bytes.length)))
    .trimStart()
    .toLowerCase();
  if (
    headText.startsWith('<svg') ||
    headText.startsWith('<?xml') ||
    headText.startsWith('<!doctype') ||
    headText.startsWith('<html') ||
    headText.startsWith('<script') ||
    headText.includes('<svg')
  ) {
    return { valid: false, reason: 'SVG, HTML, and script payloads are strictly rejected' };
  }

  // Reject ZIP / Office / JAR (PK\x03\x04), ELF (\x7fELF), PE/MZ (MZ), PDF (%PDF)
  if (
    (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) ||
    (bytes[0] === 0x7f && bytes[1] === 0x45 && bytes[2] === 0x4c && bytes[3] === 0x46) ||
    (bytes[0] === 0x4d && bytes[1] === 0x5a) ||
    (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46)
  ) {
    return { valid: false, reason: 'Executable, archive, and document files are rejected' };
  }

  if (expectedMediaType === 'image') {
    // JPEG: FF D8 FF
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return { valid: true, detectedMime: 'image/jpeg' };
    }
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      return { valid: true, detectedMime: 'image/png' };
    }
    // WebP: RIFF....WEBP
    if (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return { valid: true, detectedMime: 'image/webp' };
    }
    return { valid: false, reason: 'Only JPEG, PNG, and WebP images are supported' };
  }

  // Audio signatures
  // WebM / Matroska: 1A 45 DF A3
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return { valid: true, detectedMime: 'audio/webm' };
  }
  // OGG: OggS
  if (bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53) {
    return { valid: true, detectedMime: 'audio/ogg' };
  }
  // WAV: RIFF....WAVE
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x41 &&
    bytes[10] === 0x56 &&
    bytes[11] === 0x45
  ) {
    return { valid: true, detectedMime: 'audio/wav' };
  }
  // MP3: ID3 tag or frame sync FF FB / FF F3 / FF F2
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
    (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)
  ) {
    return { valid: true, detectedMime: 'audio/mpeg' };
  }
  // MP4 / M4A: ....ftyp
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    return { valid: true, detectedMime: 'audio/mp4' };
  }

  return { valid: false, reason: 'Unsupported audio file signature' };
}
