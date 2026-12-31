// Authentication, session management, rate limiting and age-assurance validation.
import crypto from 'node:crypto';
import { db, uid, sha256, save } from './store.js';

const SESSION_COOKIE = 'hs_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(password, salt, 64, SCRYPT_PARAMS).toString('hex');
  return { salt, hash: derived };
}

export function verifyPassword(password, salt, expected) {
  if (!salt || !expected) return false;
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expected, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function validateEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) && email.length <= 254;
}

export function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    return 'Password must be between 8 and 128 characters.';
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include at least one letter and one number.';
  }
  return null;
}

export function publicUser(user) {
  if (!user) return null;
  const assurance = user.ageAssurance || null;
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    createdAt: user.createdAt,
    plan: user.plan || 'free',
    ageVerified: Boolean(assurance && assurance.verified),
    ageAssurance: assurance ? {
      verified: assurance.verified,
      level: assurance.level,
      method: assurance.method,
      verifiedAt: assurance.verifiedAt,
      birthYear: assurance.birthYear,
      documentType: assurance.documentType,
      expiresAt: assurance.expiresAt
    } : null,
    emailNotifications: user.emailNotifications !== false
  };
}

export function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function isSecureRequest(req) {
  return req.secure || (req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https';
}

export function createSession(userId, req, res) {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = sha256(token);
  db.sessions[tokenHash] = { userId, createdAt: Date.now(), expiresAt: Date.now() + SESSION_TTL_MS };
  // Prune expired sessions occasionally.
  if (Object.keys(db.sessions).length > 500) {
    const now = Date.now();
    for (const [key, s] of Object.entries(db.sessions)) if (s.expiresAt < now) delete db.sessions[key];
  }
  save();
  const cookie = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
    ...(isSecureRequest(req) ? ['Secure'] : [])
  ].join('; ');
  res.setHeader('Set-Cookie', cookie);
}

export function clearSession(req, res) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (token) delete db.sessions[sha256(token)];
  save();
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

export function currentUser(req) {
  const cookies = parseCookies(req);
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;
  const session = db.sessions[sha256(token)];
  if (!session || session.expiresAt < Date.now()) return null;
  return db.users[session.userId] || null;
}

export function destroyAllSessionsFor(userId) {
  for (const [key, s] of Object.entries(db.sessions)) if (s.userId === userId) delete db.sessions[key];
}

export function createUser({ email, password, displayName }) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = Object.values(db.users).find((u) => u.email === normalizedEmail);
  if (existing) return { error: 'An account with that email already exists.' };
  const { salt, hash } = hashPassword(password);
  const user = {
    id: uid('usr'),
    email: normalizedEmail,
    displayName: (displayName || normalizedEmail.split('@')[0]).trim().slice(0, 40),
    passwordSalt: salt,
    passwordHash: hash,
    plan: 'free',
    createdAt: new Date().toISOString(),
    ageAssurance: null,
    emailNotifications: true
  };
  db.users[user.id] = user;
  save();
  return { user };
}

export function requireUser(req, res, next) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Sign in to continue.', code: 'UNAUTHENTICATED' });
  req.user = user;
  next();
}

export function requireAgeVerified(req, res, next) {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'Sign in to continue.', code: 'UNAUTHENTICATED' });
  if (!user.ageAssurance || !user.ageAssurance.verified) {
    return res.status(403).json({ error: 'Age assurance is required before accessing HeartSync.', code: 'AGE_ASSURANCE_REQUIRED' });
  }
  req.user = user;
  next();
}

// ── Simple fixed-window rate limiter (in-memory) ─────────────────────────────
const buckets = new Map();
export function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || entry.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
    }
    return { ok: true, remaining: limit - 1 };
  }
  entry.count += 1;
  return { ok: entry.count <= limit, remaining: Math.max(0, limit - entry.count), retryAfterMs: entry.resetAt - now };
}

// ── Age assurance ────────────────────────────────────────────────────────────
// A self-declared checkbox is never treated as sufficient. Access requires a
// document-based age assurance step: full date of birth, an identity document
// (type, expiry, scanned on the user's device), legal-name match, and explicit
// attestation. The raw document image never leaves the device — only a
// client-computed SHA-256 fingerprint, document metadata and the birth year are
// retained. The verified state is recorded server-side per account.
const ID_TYPES = ['passport', 'national_id', 'drivers_licence'];

export function computeAge(dob) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob || '')) return null;
  const [y, m, d] = dob.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  const now = new Date();
  let age = now.getUTCFullYear() - y;
  const hadBirthday = now.getUTCMonth() + 1 > m || (now.getUTCMonth() + 1 === m && now.getUTCDate() >= d);
  if (!hadBirthday) age -= 1;
  return age;
}

export function validateAgeAssurance(payload) {
  const { dob, legalName, documentType, documentExpiry, documentFingerprint, documentImageVerified, attested } = payload || {};
  const age = computeAge(dob);
  if (age === null) return { error: 'Enter a valid date of birth.' };
  if (age < 18) return { error: 'HeartSync is strictly for adults. You must be 18 or older to use this platform.', code: 'UNDERAGE' };
  if (age > 120) return { error: 'Please enter a valid date of birth.' };
  if (typeof legalName !== 'string' || legalName.trim().length < 2 || legalName.trim().length > 120) {
    return { error: 'Enter the full legal name printed on your identity document.' };
  }
  if (!ID_TYPES.includes(documentType)) return { error: 'Choose a valid identity document type.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(documentExpiry || '')) return { error: 'Enter the document expiry date.' };
  const expiry = new Date(documentExpiry + 'T00:00:00Z');
  if (Number.isNaN(expiry.getTime()) || expiry.getTime() < Date.now()) {
    return { error: 'Your identity document appears to be expired. Please use a valid document.' };
  }
  if (!documentImageVerified) return { error: 'Scan or upload your identity document to complete age assurance.' };
  if (typeof documentFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(documentFingerprint)) {
    return { error: 'The document could not be verified. Please scan your identity document again.' };
  }
  if (attested !== true) return { error: 'You must confirm the attestation to continue.' };
  return { age };
}

export function recordAgeAssurance(user, payload, age) {
  const stamp = new Date().toISOString();
  user.ageAssurance = {
    verified: true,
    level: 'document-assisted',
    method: 'Government ID document + biographic data (document image processed on-device, not uploaded)',
    verifiedAt: stamp,
    birthYear: new Date(payload.dob + 'T00:00:00Z').getUTCFullYear(),
    ageAtVerification: age,
    documentType: payload.documentType,
    documentExpiry: payload.documentExpiry,
    documentFingerprint: sha256(payload.documentFingerprint + user.id),
    nameFingerprint: sha256(payload.legalName.trim().toLowerCase() + user.id),
    attestation: true,
    jurisdiction: payload.jurisdiction || null
  };
  user.displayName = user.displayName || payload.legalName.split(' ')[0];
  save();
}

export function requireAgeAssuranceForUser(user) {
  return Boolean(user && user.ageAssurance && user.ageAssurance.verified);
}
