/* Authentication helpers built on the Web Crypto API.
 *
 * Web Crypto is available in Node 20+, Vercel Functions and Cloudflare
 * Workers, so the same code runs on every target. Password hashes use
 * PBKDF2-SHA256 (scrypt is not available on Workers). Legacy scrypt hashes
 * created by earlier local builds are still accepted on Node.
 */

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const PASSWORD_ITERATIONS = 60_000;
const LEGACY_HASH_RE = /^[0-9a-f]{128}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const webcrypto = globalThis.crypto;

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function validEmail(email) {
  return EMAIL_RE.test(normalizeEmail(email));
}

/* ---------------- encoding helpers ---------------- */

function toHex(bytes) {
  let out = '';
  for (const b of bytes) out += b.toString(16).padStart(2, '0');
  return out;
}

function fromHex(hex) {
  const clean = String(hex || '');
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToB64url(bytes) {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlToBytes(value) {
  const text = String(value || '');
  const padded = text.replace(/-/g, '+').replace(/_/g, '/')
    + '='.repeat((4 - (text.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function textToB64url(text) {
  return bytesToB64url(encoder.encode(text));
}

function constantTimeEqual(a, b) {
  const left = String(a);
  const right = String(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

/* ---------------- passwords ---------------- */

async function pbkdf2(password, salt, iterations) {
  const key = await webcrypto.subtle.importKey(
    'raw',
    encoder.encode(String(password)),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await webcrypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    key,
    256,
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password) {
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const derived = await pbkdf2(password, salt, PASSWORD_ITERATIONS);
  return {
    hash: `pbkdf2$${PASSWORD_ITERATIONS}$${toHex(salt)}$${toHex(derived)}`,
    salt: toHex(salt),
  };
}

export async function verifyPassword(password, salt, expectedHash) {
  const stored = String(expectedHash || '');

  if (stored.startsWith('pbkdf2$')) {
    const [, iterationText, saltHex, hashHex] = stored.split('$');
    const iterations = Number(iterationText) || PASSWORD_ITERATIONS;
    if (!saltHex || !hashHex) return false;
    const derived = await pbkdf2(password, fromHex(saltHex), iterations);
    return constantTimeEqual(toHex(derived), hashHex);
  }

  // Legacy local development hashes (scrypt, only available on Node).
  if (LEGACY_HASH_RE.test(stored) && salt) {
    try {
      const nodeCrypto = await import('node:crypto');
      if (typeof nodeCrypto.scryptSync !== 'function') return false;
      const actual = nodeCrypto.scryptSync(String(password), String(salt), 64).toString('hex');
      return constantTimeEqual(actual, stored.toLowerCase());
    } catch {
      return false;
    }
  }

  return false;
}

/* ---------------- tokens ---------------- */

async function hmacKey(secret) {
  return webcrypto.subtle.importKey(
    'raw',
    encoder.encode(String(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function signToken(user, { secret, expiryDays = 7 }) {
  const header = textToB64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const nowSeconds = Math.floor(Date.now() / 1000);
  const payload = textToB64url(JSON.stringify({
    sub: String(user.id),
    email: user.email,
    plan: user.plan || 'Free',
    iat: nowSeconds,
    exp: nowSeconds + Number(expiryDays) * 24 * 60 * 60,
  }));
  const data = `${header}.${payload}`;
  const key = await hmacKey(secret);
  const signature = await webcrypto.subtle.sign('HMAC', key, encoder.encode(data));
  return `${data}.${bytesToB64url(new Uint8Array(signature))}`;
}

export async function verifyToken(token, { secret }) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  try {
    const key = await hmacKey(secret);
    const valid = await webcrypto.subtle.verify(
      'HMAC',
      key,
      b64urlToBytes(signature),
      encoder.encode(`${header}.${payload}`),
    );
    if (!valid) return null;
    const claims = JSON.parse(decoder.decode(b64urlToBytes(payload)));
    if (!claims.exp || claims.exp < Math.floor(Date.now() / 1000)) return null;
    return claims;
  } catch {
    return null;
  }
}

export function bearerToken(c) {
  const header = c.req.header('authorization') || c.req.header('Authorization') || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function requireAuth(config) {
  return async function requireAuthMiddleware(c, next) {
    const claims = await verifyToken(bearerToken(c), config);
    if (!claims) return c.json({ message: 'Please sign in again.' }, 401);
    c.set('user', claims);
    await next();
  };
}
