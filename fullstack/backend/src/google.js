/* Google Identity Services ID-token verification.
 *
 * The browser signs the user in with Google and receives a signed ID token
 * (JWT). We verify it here with Google's published JWKS before creating a
 * session, so the browser can never forge an email address.
 *
 * Works on both Node 20+ and Cloudflare Workers through the Web Crypto API.
 */

const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);
const CLOCK_SKEW_SECONDS = 60;
const MAX_KEY_AGE_MS = 60 * 60 * 1000;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

let keyCache = null;

function base64UrlToBytes(value) {
  const text = String(value || '');
  const padded = text.replace(/-/g, '+').replace(/_/g, '/')
    + '='.repeat((4 - (text.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function decodeJson(value) {
  return JSON.parse(decoder.decode(base64UrlToBytes(value)));
}

function cacheTtl(response) {
  const header = response.headers.get('cache-control') || '';
  const match = header.match(/max-age=(\d+)/i);
  const ttl = match ? Number(match[1]) * 1000 : MAX_KEY_AGE_MS;
  return Math.max(60_000, Math.min(ttl, MAX_KEY_AGE_MS));
}

async function googleKeys(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && keyCache && keyCache.expiresAt > now) return keyCache.keys;

  const response = await fetch(GOOGLE_CERTS_URL, {
    headers: { accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Google key fetch failed (${response.status}).`);

  const body = await response.json();
  const keys = new Map();
  for (const jwk of body?.keys || []) {
    if (jwk?.kid && jwk?.n && jwk?.e) keys.set(jwk.kid, jwk);
  }
  if (!keys.size) throw new Error('Google returned no signing keys.');

  keyCache = { keys, expiresAt: now + cacheTtl(response) };
  return keys;
}

async function verifySignature(parts, jwk) {
  const key = await globalThis.crypto.subtle.importKey(
    'jwk',
    { kty: jwk.kty || 'RSA', n: jwk.n, e: jwk.e, alg: jwk.alg || 'RS256', ext: true },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  return globalThis.crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    base64UrlToBytes(parts[2]),
    encoder.encode(`${parts[0]}.${parts[1]}`),
  );
}

/**
 * Verify a Google ID token and return the trusted profile fields.
 * Returns null for anything invalid: bad signature, wrong audience, expired,
 * unverified email, or an unexpected issuer.
 */
export async function verifyGoogleIdToken(credential, clientId) {
  if (!credential || !clientId) return null;

  const parts = String(credential).split('.');
  if (parts.length !== 3) return null;

  let header;
  let payload;
  try {
    header = decodeJson(parts[0]);
    payload = decodeJson(parts[1]);
  } catch {
    return null;
  }

  if (header?.alg !== 'RS256' || !header?.kid) return null;

  let keys = await googleKeys().catch(() => null);
  let jwk = keys?.get(header.kid);
  if (!jwk) {
    // Google rotates keys; refresh once when the kid is unknown.
    keys = await googleKeys(true).catch(() => null);
    jwk = keys?.get(header.kid);
  }
  if (!jwk) return null;

  let valid = false;
  try {
    valid = await verifySignature(parts, jwk);
  } catch {
    return null;
  }
  if (!valid) return null;

  const now = Math.floor(Date.now() / 1000);
  const audiences = Array.isArray(payload?.aud) ? payload.aud : [payload?.aud];
  const issuer = String(payload?.iss || '');
  const expiry = Number(payload?.exp || 0);
  const issuedAt = Number(payload?.iat || 0);
  const emailVerified = payload?.email_verified === true || payload?.email_verified === 'true';

  if (!GOOGLE_ISSUERS.has(issuer)) return null;
  if (!audiences.map(String).includes(String(clientId))) return null;
  if (payload?.azp && String(payload.azp) !== String(clientId)) return null;
  if (!expiry || expiry < now - CLOCK_SKEW_SECONDS) return null;
  if (issuedAt && issuedAt > now + CLOCK_SKEW_SECONDS) return null;
  if (!payload?.sub || !payload?.email || !emailVerified) return null;

  return {
    sub: String(payload.sub),
    email: String(payload.email).trim().toLowerCase(),
    name: String(payload.name || '').trim(),
    picture: String(payload.picture || '').trim(),
  };
}
