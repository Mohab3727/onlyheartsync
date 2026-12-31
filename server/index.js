// HeartSync API server — Express 4, ESM.
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { db, uid, save } from './store.js';
import { PERSONAS, REGIONS, personaPublic, personaPrivate } from './personas.js';
import { renderPortrait } from './avatars.js';
import {
  createUser, publicUser, createSession, clearSession, currentUser, destroyAllSessionsFor,
  requireUser, requireAgeVerified, rateLimit, validateEmail, validatePassword, verifyPassword,
  validateAgeAssurance, recordAgeAssurance, hashPassword
} from './auth.js';
import { engineInfo, generateReply, extractMemory } from './ai.js';
import {
  PLANS, planById, planPublic, billingStatus, createCheckoutSession, createPortalSession,
  syncCheckoutSession, verifyWebhook, handleWebhookEvent
} from './billing.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// ── Security headers ─────────────────────────────────────────────────────────
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'",
    "img-src 'self' data: blob:",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "script-src 'self'",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'"
  ].join('; '));
  next();
});

function clientIp(req) {
  return (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || 'unknown';
}

// Stripe webhook needs the raw body — register before the JSON parser.
app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  try {
    const event = verifyWebhook(req.body, req.headers['stripe-signature']);
    const result = handleWebhookEvent(event);
    res.json(result);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message, code: err.code || 'WEBHOOK_ERROR' });
  }
});

app.use(express.json({ limit: '128kb' }));

// ── Helpers ──────────────────────────────────────────────────────────────────
function personaBySlug(slug) {
  return PERSONAS.find((p) => p.slug === slug) || null;
}
function originUrl(req) {
  const configured = process.env.PUBLIC_URL;
  if (configured) return configured.replace(/\/$/, '');
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  return `${proto}://${req.get('host')}`;
}
function blockKey(userId, slug) { return `${userId}:${slug}`; }
function isBlocked(userId, slug) { return Boolean(db.blocks[blockKey(userId, slug)]); }
function todayKey() { return new Date().toISOString().slice(0, 10); }
function userThreads(userId) {
  return Object.values(db.threads).filter((t) => t.userId === userId).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}
function threadMessages(threadId) {
  return (db.messages[threadId] || []).slice().sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}
function threadSummary(t) {
  const p = personaBySlug(t.personaSlug);
  const msgs = threadMessages(t.id);
  const last = msgs[msgs.length - 1] || null;
  return {
    id: t.id,
    persona: p ? personaPublic(p) : null,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
    messageCount: msgs.length,
    unread: msgs.filter((m) => m.role === 'assistant' && m.createdAt > (t.lastReadAt || '')).length,
    lastMessage: last ? { role: last.role, content: last.content, createdAt: last.createdAt } : null
  };
}
function getOrCreateThread(userId, slug) {
  const existing = Object.values(db.threads).find((t) => t.userId === userId && t.personaSlug === slug);
  if (existing) return existing;
  const now = new Date().toISOString();
  const thread = { id: uid('thr'), userId, personaSlug: slug, createdAt: now, updatedAt: now, lastReadAt: now, blocked: false };
  db.threads[thread.id] = thread;
  db.messages[thread.id] = [];
  db.memories[thread.id] = { name: null, likes: [], topics: [] };
  save();
  return thread;
}
function recordEvent(type, data) {
  db.events.push({ id: uid('evt'), type, at: new Date().toISOString(), ...data });
  if (db.events.length > 2000) db.events = db.events.slice(-1000);
}

// ── Health & meta ────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'heartsync',
    profiles: PERSONAS.length,
    regions: { us: PERSONAS.filter((p) => p.region === 'us').length, eu: PERSONAS.filter((p) => p.region === 'eu').length },
    ai: engineInfo(),
    billing: billingStatus().configured ? 'configured' : 'unconfigured'
  });
});

app.get('/api/meta', (req, res) => {
  res.json({ engine: engineInfo(), billing: billingStatus(), regions: Object.values(REGIONS) });
});

// ── Persona portraits (SVG) ──────────────────────────────────────────────────
function serveAvatar(req, res) {
  const slug = String(req.params.slug || '').replace(/\.svg$/, '');
  const p = personaBySlug(slug);
  if (!p) return res.status(404).type('text/plain').send('Not found');
  const variant = Math.min(2, Math.max(0, Number(req.query.v) || Number(req.query.variant) || 0));
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
  res.send(renderPortrait(p, variant));
}
app.get('/avatars/:slug', serveAvatar);
app.get('/api/avatars/:slug', serveAvatar);

// ── Profiles (Discover) ──────────────────────────────────────────────────────
app.get('/api/profiles', (req, res) => {
  const { region, q, vibe, interest, sort } = req.query;
  let list = PERSONAS.map(personaPublic);
  if (region && ['us', 'eu'].includes(String(region))) list = list.filter((p) => p.region === region);
  if (vibe && String(vibe).trim()) list = list.filter((p) => p.commStyle && PERSONA_VIBES[p.id] === String(vibe));
  if (interest && String(interest).trim()) {
    const needle = String(interest).trim().toLowerCase();
    list = list.filter((p) => p.interests.some((i) => i.toLowerCase().includes(needle)));
  }
  if (q && String(q).trim()) {
    const needle = String(q).trim().toLowerCase();
    list = list.filter((p) => [p.name, p.city, p.country, p.archetype, p.tagline, p.bio, p.personality, p.work, ...p.interests].join(' ').toLowerCase().includes(needle));
  }
  if (sort === 'name') list = list.slice().sort((a, b) => a.name.localeCompare(b.name));
  res.json({
    total: PERSONAS.length,
    counts: {
      us: PERSONAS.filter((p) => p.region === 'us').length,
      eu: PERSONAS.filter((p) => p.region === 'eu').length,
      shown: list.length
    },
    regions: Object.values(REGIONS),
    vibes: [...new Set(PERSONAS.map((p) => p.vibe))],
    profiles: list
  });
});
const PERSONA_VIBES = Object.fromEntries(PERSONAS.map((p) => [p.slug, p.vibe]));

app.get('/api/profiles/:slug', (req, res) => {
  const p = personaBySlug(req.params.slug);
  if (!p) return res.status(404).json({ error: 'Profile not found.' });
  const user = currentUser(req);
  res.json({
    profile: personaPrivate(p),
    blocked: user ? isBlocked(user.id, p.slug) : false,
    threadId: user ? (Object.values(db.threads).find((t) => t.userId === user.id && t.personaSlug === p.slug)?.id || null) : null
  });
});

app.get('/api/regions/:key', (req, res) => {
  const region = REGIONS[req.params.key];
  if (!region) return res.status(404).json({ error: 'Unknown region.' });
  res.json({ region, profiles: PERSONAS.filter((p) => p.region === region.key).map(personaPublic) });
});

// ── Auth ─────────────────────────────────────────────────────────────────────
app.post('/api/auth/register', (req, res) => {
  const limit = rateLimit(`register:${clientIp(req)}`, 8, 10 * 60 * 1000);
  if (!limit.ok) return res.status(429).json({ error: 'Too many attempts. Please try again in a few minutes.' });
  const { email, password, displayName, ageConfirmed } = req.body || {};
  if (!validateEmail(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
  const pwError = validatePassword(password);
  if (pwError) return res.status(400).json({ error: pwError });
  if (ageConfirmed !== true) return res.status(400).json({ error: 'You must confirm that you are 18 or older to create an account.' });
  const result = createUser({ email, password, displayName });
  if (result.error) return res.status(409).json({ error: result.error });
  const user = result.user;
  // Never treat the self-declaration as verification: document-based assurance is still required.
  user.ageAssurance = null;
  save();
  createSession(user.id, req, res);
  recordEvent('register', { userId: user.id });
  res.status(201).json({ user: publicUser(user) });
});

app.post('/api/auth/login', (req, res) => {
  const limit = rateLimit(`login:${clientIp(req)}`, 12, 10 * 60 * 1000);
  if (!limit.ok) return res.status(429).json({ error: 'Too many sign-in attempts. Please wait a few minutes.' });
  const { email, password } = req.body || {};
  const normalized = String(email || '').trim().toLowerCase();
  const user = Object.values(db.users).find((u) => u.email === normalized);
  if (!user || !verifyPassword(String(password || ''), user.passwordSalt, user.passwordHash)) {
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  }
  createSession(user.id, req, res);
  recordEvent('login', { userId: user.id });
  res.json({ user: publicUser(user) });
});

app.post('/api/auth/logout', (req, res) => {
  clearSession(req, res);
  res.json({ ok: true });
});

app.get('/api/auth/me', (req, res) => {
  const user = currentUser(req);
  res.json({ user: publicUser(user) });
});

app.post('/api/auth/profile', requireUser, (req, res) => {
  const { displayName, emailNotifications } = req.body || {};
  if (typeof displayName === 'string') {
    const clean = displayName.trim().slice(0, 40);
    if (clean.length < 2) return res.status(400).json({ error: 'Display name must be at least 2 characters.' });
    req.user.displayName = clean;
  }
  if (typeof emailNotifications === 'boolean') req.user.emailNotifications = emailNotifications;
  save();
  res.json({ user: publicUser(req.user) });
});

app.post('/api/auth/password', requireUser, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!verifyPassword(String(currentPassword || ''), req.user.passwordSalt, req.user.passwordHash)) {
    return res.status(403).json({ error: 'Your current password is incorrect.' });
  }
  const pwError = validatePassword(newPassword);
  if (pwError) return res.status(400).json({ error: pwError });
  const { salt, hash } = hashPassword(newPassword);
  req.user.passwordSalt = salt;
  req.user.passwordHash = hash;
  destroyAllSessionsFor(req.user.id);
  save();
  createSession(req.user.id, req, res);
  res.json({ ok: true });
});

app.delete('/api/auth/account', requireUser, (req, res) => {
  const { password } = req.body || {};
  if (!verifyPassword(String(password || ''), req.user.passwordSalt, req.user.passwordHash)) {
    return res.status(403).json({ error: 'Password confirmation failed.' });
  }
  return purgeAccount(req, res);
});

// ── Account overview, export and confirmed deletion ──────────────────────────
app.get('/api/account', requireUser, (req, res) => {
  const threads = userThreads(req.user.id);
  const messageCount = threads.reduce((n, t) => n + threadMessages(t.id).length, 0);
  const blocked = Object.values(db.blocks)
    .filter((b) => b.userId === req.user.id)
    .map((b) => {
      const p = personaBySlug(b.slug);
      return {
        slug: b.slug,
        blockedAt: b.blockedAt,
        name: p ? p.name : b.slug,
        tagline: p ? p.tagline : '',
        avatarUrl: `/api/avatars/${b.slug}.svg`
      };
    });
  const reports = db.reports
    .filter((r) => r.userId === req.user.id)
    .slice().reverse()
    .map((r) => {
      const p = personaBySlug(r.personaSlug);
      return {
        id: r.id,
        reference: r.reference,
        slug: r.personaSlug,
        name: p ? p.name : r.personaSlug,
        category: r.category,
        status: r.status,
        createdAt: r.createdAt
      };
    });
  res.json({
    user: publicUser(req.user),
    stats: { conversations: threads.length, messages: messageCount },
    blocked,
    reports
  });
});

app.get('/api/account/export', requireUser, (req, res) => {
  const conversations = userThreads(req.user.id).map((t) => ({
    id: t.id,
    personaSlug: t.personaSlug,
    characterName: personaBySlug(t.personaSlug)?.name || t.personaSlug,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
    messages: threadMessages(t.id).map((m) => ({
      role: m.role,
      content: m.content,
      createdAt: m.createdAt,
      engine: m.engine || null
    })),
    memory: db.memories[t.id] || null
  }));
  const blocks = Object.values(db.blocks).filter((b) => b.userId === req.user.id).map((b) => ({ ...b }));
  const reports = db.reports.filter((r) => r.userId === req.user.id).map((r) => ({ ...r }));
  res.json({ exportedAt: new Date().toISOString(), account: publicUser(req.user), conversations, blocks, reports });
});

app.delete('/api/account', requireUser, (req, res) => {
  if (req.body?.confirm !== 'DELETE') {
    return res.status(400).json({ error: 'Type DELETE to confirm account deletion.' });
  }
  return purgeAccount(req, res);
});

function purgeAccount(req, res) {
  const userId = req.user.id;
  for (const t of Object.values(db.threads)) {
    if (t.userId === userId) {
      delete db.threads[t.id];
      delete db.messages[t.id];
      delete db.memories[t.id];
    }
  }
  for (const key of Object.keys(db.blocks)) if (key.startsWith(`${userId}:`)) delete db.blocks[key];
  db.reports = db.reports.filter((r) => r.userId !== userId);
  delete db.users[userId];
  destroyAllSessionsFor(userId);
  save();
  clearSession(req, res);
  res.json({ ok: true });
}

app.post('/api/auth/age-assurance', requireUser, (req, res) => {
  const limit = rateLimit(`age:${req.user.id}`, 10, 60 * 60 * 1000);
  if (!limit.ok) return res.status(429).json({ error: 'Too many attempts. Please try again later.' });
  const result = validateAgeAssurance(req.body);
  if (result.error) return res.status(result.code === 'UNDERAGE' ? 403 : 400).json({ error: result.error, code: result.code || 'INVALID_AGE_DATA' });
  recordAgeAssurance(req.user, req.body, result.age);
  recordEvent('age_assurance', { userId: req.user.id, level: 'document-assisted', documentType: req.body.documentType });
  res.json({ user: publicUser(req.user) });
});

// ── Conversations ────────────────────────────────────────────────────────────
app.get('/api/conversations', requireAgeVerified, (req, res) => {
  const threads = userThreads(req.user.id)
    .filter((t) => personaBySlug(t.personaSlug))
    .map((t) => ({ ...threadSummary(t), blocked: isBlocked(req.user.id, t.personaSlug) }));
  res.json({ conversations: threads });
});

app.post('/api/conversations', requireAgeVerified, (req, res) => {
  const { slug, content } = req.body || {};
  const p = personaBySlug(slug);
  if (!p) return res.status(404).json({ error: 'Profile not found.' });
  if (isBlocked(req.user.id, p.slug)) return res.status(403).json({ error: 'You have blocked this character. Unblock in your account to chat again.', code: 'BLOCKED' });
  const plan = planById(req.user.plan);
  const threads = userThreads(req.user.id);
  const existing = threads.find((t) => t.personaSlug === p.slug);
  if (!existing && threads.length >= plan.limits.activeThreads) {
    return res.status(402).json({
      error: `Your ${plan.name} plan includes ${plan.limits.activeThreads} active conversations. Upgrade to start more.`,
      code: 'PLAN_LIMIT',
      limit: 'activeThreads'
    });
  }
  const thread = getOrCreateThread(req.user.id, p.slug);
  thread.lastReadAt = new Date().toISOString();
  save();
  res.status(existing ? 200 : 201).json({ conversation: threadSummary(thread) });
});

app.get('/api/conversations/:id', requireAgeVerified, (req, res) => {
  const thread = db.threads[req.params.id];
  if (!thread || thread.userId !== req.user.id) return res.status(404).json({ error: 'Conversation not found.' });
  const p = personaBySlug(thread.personaSlug);
  const msgs = threadMessages(thread.id);
  thread.lastReadAt = new Date().toISOString();
  save();
  res.json({
    conversation: threadSummary(thread),
    persona: p ? personaPrivate(p) : null,
    blocked: isBlocked(req.user.id, thread.personaSlug),
    messages: msgs.map((m) => ({ id: m.id, role: m.role, content: m.content, createdAt: m.createdAt, engine: m.engine || null })),
    memory: db.memories[thread.id] || null,
    engine: engineInfo()
  });
});

app.post('/api/conversations/:id/messages', requireAgeVerified, async (req, res) => {
  const thread = db.threads[req.params.id];
  if (!thread || thread.userId !== req.user.id) return res.status(404).json({ error: 'Conversation not found.' });
  const p = personaBySlug(thread.personaSlug);
  if (!p) return res.status(404).json({ error: 'Profile not found.' });
  if (isBlocked(req.user.id, thread.personaSlug)) return res.status(403).json({ error: 'This character is blocked. Unblock in your account to continue.', code: 'BLOCKED' });
  const limit = rateLimit(`msg:${req.user.id}`, 40, 60 * 1000);
  if (!limit.ok) return res.status(429).json({ error: 'You are sending messages very quickly. Please slow down for a moment.' });

  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  if (!content) return res.status(400).json({ error: 'Write a message first.' });
  if (content.length > 1200) return res.status(400).json({ error: 'Messages are limited to 1,200 characters.' });

  const plan = planById(req.user.plan);
  const key = todayKey();
  if (req.user.dailyUsage?.date !== key) req.user.dailyUsage = { date: key, count: 0 };
  if (Number.isFinite(plan.limits.dailyMessages) && req.user.dailyUsage.count >= plan.limits.dailyMessages) {
    return res.status(402).json({
      error: `You have reached today's ${plan.limits.dailyMessages}-message limit on the ${plan.name} plan. Upgrade for more.`,
      code: 'PLAN_LIMIT',
      limit: 'dailyMessages'
    });
  }

  const history = threadMessages(thread.id);
  const now = new Date().toISOString();
  const userMessage = { id: uid('msg'), threadId: thread.id, role: 'user', content, createdAt: now };
  db.messages[thread.id] = [...(db.messages[thread.id] || []), userMessage];
  req.user.dailyUsage.count += 1;

  const memory = extractMemory(content, db.memories[thread.id]);
  db.memories[thread.id] = memory;

  // First-time users get a welcome message prepended by the engine history, not stored twice.
  const reply = await generateReply({ persona: p, history, userMessage: content, memory, userName: req.user.displayName });
  const assistantMessage = {
    id: uid('msg'), threadId: thread.id, role: 'assistant', content: reply.text, createdAt: new Date().toISOString(),
    engine: reply.engine, model: reply.model
  };
  db.messages[thread.id].push(assistantMessage);
  thread.updatedAt = assistantMessage.createdAt;
  thread.lastReadAt = assistantMessage.createdAt;
  save();
  res.json({
    userMessage,
    assistantMessage,
    engine: { mode: reply.engine, model: reply.model, fallback: Boolean(reply.fallback) },
    usage: { date: key, count: req.user.dailyUsage.count, limit: Number.isFinite(plan.limits.dailyMessages) ? plan.limits.dailyMessages : null }
  });
});

app.delete('/api/conversations/:id', requireAgeVerified, (req, res) => {
  const thread = db.threads[req.params.id];
  if (!thread || thread.userId !== req.user.id) return res.status(404).json({ error: 'Conversation not found.' });
  delete db.threads[thread.id];
  delete db.messages[thread.id];
  delete db.memories[thread.id];
  save();
  res.json({ ok: true });
});

// ── Blocking & reporting ─────────────────────────────────────────────────────
app.post('/api/profiles/:slug/block', requireUser, (req, res) => {
  const p = personaBySlug(req.params.slug);
  if (!p) return res.status(404).json({ error: 'Profile not found.' });
  db.blocks[blockKey(req.user.id, p.slug)] = { userId: req.user.id, slug: p.slug, blockedAt: new Date().toISOString() };
  save();
  res.json({ ok: true, blocked: true });
});

app.delete('/api/profiles/:slug/block', requireUser, (req, res) => {
  const key = blockKey(req.user.id, req.params.slug);
  delete db.blocks[key];
  save();
  res.json({ ok: true, blocked: false });
});

app.get('/api/blocks', requireUser, (req, res) => {
  const list = Object.values(db.blocks)
    .filter((b) => b.userId === req.user.id)
    .map((b) => ({ ...b, persona: personaBySlug(b.slug) ? personaPublic(personaBySlug(b.slug)) : null }));
  res.json({ blocks: list });
});

app.post('/api/reports', requireUser, (req, res) => {
  const limit = rateLimit(`report:${req.user.id}`, 10, 60 * 60 * 1000);
  if (!limit.ok) return res.status(429).json({ error: 'Too many reports submitted. Please try again later.' });
  const { slug, category, details, conversationId } = req.body || {};
  const p = personaBySlug(slug);
  if (!p) return res.status(404).json({ error: 'Profile not found.' });
  const categories = ['impersonation', 'deceptive_identity', 'harassment', 'age_safety', 'inappropriate_content', 'other'];
  if (!categories.includes(category)) return res.status(400).json({ error: 'Choose a report reason.' });
  const report = {
    id: uid('rep'),
    userId: req.user.id,
    personaSlug: p.slug,
    category,
    details: typeof details === 'string' ? details.trim().slice(0, 1000) : '',
    conversationId: conversationId || null,
    status: 'received',
    createdAt: new Date().toISOString(),
    reference: crypto.randomBytes(4).toString('hex').toUpperCase()
  };
  db.reports.push(report);
  if (db.reports.length > 5000) db.reports = db.reports.slice(-2500);
  recordEvent('report', { userId: req.user.id, slug: p.slug, category });
  save();
  res.status(201).json({ ok: true, report: { id: report.id, reference: report.reference, status: report.status, category: report.category, createdAt: report.createdAt } });
});

// ── Billing ──────────────────────────────────────────────────────────────────
app.get('/api/billing/plans', (req, res) => {
  res.json({ plans: PLANS.map(planPublic), billing: billingStatus(), currentPlan: currentUser(req)?.plan || 'free' });
});

app.post('/api/billing/checkout', requireUser, async (req, res) => {
  const { planId } = req.body || {};
  try {
    const session = await createCheckoutSession({ user: req.user, planId, originUrl: originUrl(req) });
    recordEvent('checkout_started', { userId: req.user.id, planId });
    res.json(session);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Checkout could not be started.', code: err.code || 'CHECKOUT_ERROR' });
  }
});

app.post('/api/billing/portal', requireUser, async (req, res) => {
  try {
    const portal = await createPortalSession({ user: req.user, originUrl: originUrl(req) });
    res.json(portal);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Billing portal unavailable.', code: err.code || 'PORTAL_ERROR' });
  }
});

app.post('/api/billing/confirm', requireUser, async (req, res) => {
  const { sessionId } = req.body || {};
  if (!sessionId || !String(sessionId).startsWith('cs_')) return res.status(400).json({ error: 'Missing checkout session.' });
  try {
    const result = await syncCheckoutSession(String(sessionId), req.user);
    res.json({ ...result, user: publicUser(req.user) });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'Unable to verify payment.', code: err.code || 'CONFIRM_ERROR' });
  }
});

app.get('/api/billing/status', requireUser, (req, res) => {
  res.json({ user: publicUser(req.user), billing: billingStatus(), plan: planPublic(planById(req.user.plan)) });
});

// ── API 404 ──────────────────────────────────────────────────────────────────
app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint not found.' }));

// ── Static assets ────────────────────────────────────────────────────────────
app.use('/brand', express.static(path.join(PUBLIC, 'brand'), { maxAge: '30d', immutable: true }));
app.use(express.static(PUBLIC, { maxAge: '7d' }));
app.use('/assets', express.static(path.join(DIST, 'assets'), { maxAge: '30d', immutable: true }));
app.get('/robots.txt', (req, res) => res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /discover\nDisallow: /messages\nDisallow: /upgrade\nDisallow: /account\n'));
app.get('/sitemap.xml', (req, res) => {
  const base = originUrl(req);
  const urls = ['/', '/discover', '/privacy', '/terms', '/safety', ...PERSONAS.map((p) => `/p/${p.slug}`)];
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${base}${u}</loc></url>`).join('\n')}\n</urlset>\n`);
});

// ── SSR meta injection + SPA fallback ────────────────────────────────────────
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function injectMeta(html, { title, description, image, noindex }) {
  let out = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`);
  const tags = [
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    image ? `<meta property="og:image" content="${escapeHtml(image)}" />` : '',
    `<meta property="og:type" content="website" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    noindex ? '<meta name="robots" content="noindex,nofollow" />' : ''
  ].filter(Boolean).join('\n    ');
  out = out.replace(/<meta name="description"[^>]*>/, '');
  out = out.replace('</head>', `    ${tags}\n  </head>`);
  return out;
}

function sendApp(req, res) {
  const indexFile = path.join(DIST, 'index.html');
  if (!fs.existsSync(indexFile)) {
    return res.status(503).type('text/html').send('<h1>HeartSync</h1><p>The front-end bundle is not built yet. Run <code>npm run build</code>.</p>');
  }
  const html = fs.readFileSync(indexFile, 'utf8');
  const base = originUrl(req);
  if (req.path.startsWith('/p/')) {
    const p = personaBySlug(req.path.slice(3));
    if (p) {
      const title = `${p.name} — ${p.archetype} | HeartSync AI`;
      const description = `${p.tagline} Meet ${p.name}, a fictional AI companion in ${p.city}, ${p.country}. ${p.disclosure}.`;
      res.type('html').send(injectMeta(html, { title, description, image: `${base}/avatars/${p.slug}.svg` }));
      return;
    }
  }
  const privateRoute = /^\/(discover|messages|upgrade|account|login|register)/.test(req.path);
  res.type('html').send(injectMeta(html, {
    title: 'HeartSync — AI Companions & Social Discovery for Adults',
    description: 'HeartSync is a premium, adults-only AI social platform. Discover 50 distinct AI personalities across the US and Europe — every character transparently disclosed as AI.',
    image: `${base}/brand/heartsync-logo.jpeg`,
    noindex: privateRoute
  }));
}

app.get('*', sendApp);

// ── Global error handler ─────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('[server] error:', err.message);
  if (res.headersSent) return next(err);
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body.' });
  res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[heartsync] listening on 0.0.0.0:${PORT} · ${PERSONAS.length} AI personas · AI engine: ${engineInfo().mode} · payments: ${billingStatus().configured ? 'configured' : 'unconfigured'}`);
});

export default app;
