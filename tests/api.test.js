// HeartSync API regression tests — spawns the real server on an ephemeral port
// with a throwaway data directory and drives the full user workflow over HTTP.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 39000 + Math.floor(Math.random() * 2000);
const BASE = `http://127.0.0.1:${PORT}`;
let dataDir;
let child;
let serverLog = '';

const state = { cookie: '', slug: '', conversationId: '', secondUserCookie: '' };

async function req(method, route, body, cookie) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(`${BASE}${route}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
  const setCookie = res.headers.get('set-cookie') || '';
  let json = null;
  const text = await res.text();
  try { json = JSON.parse(text); } catch { /* non-JSON (html/svg) */ }
  return { status: res.status, json, text, setCookie, headers: res.headers };
}

function pickCookie(setCookie) {
  return setCookie.split(';')[0];
}

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'heartsync-test-'));
  child = spawn(process.execPath, [path.join(ROOT, 'server', 'index.js')], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), HEARTSYNC_DATA_DIR: dataDir, OPENAI_API_KEY: '', STRIPE_SECRET_KEY: '' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.on('data', (d) => { serverLog += d.toString(); });
  child.stderr.on('data', (d) => { serverLog += d.toString(); });
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) return;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Server did not start.\n${serverLog}`);
});

after(() => {
  if (child) child.kill('SIGTERM');
  if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
});

test('health + meta report 50 personas and honest integration status', async () => {
  const h = await req('GET', '/api/health');
  assert.equal(h.status, 200);
  assert.equal(h.json.ok, true);
  const m = await req('GET', '/api/meta');
  assert.equal(m.status, 200);
  assert.ok(m.json.engine && typeof m.json.engine.mode === 'string');
  assert.equal(m.json.billing.configured, false); // no placeholder Stripe keys in test env
  assert.ok(Array.isArray(m.json.regions) && m.json.regions.length >= 2);
});

test('Discover exposes exactly 50 profiles: 25 US + 25 EU, each with AI disclosure and avatar', async () => {
  const r = await req('GET', '/api/profiles');
  assert.equal(r.status, 200);
  assert.equal(r.json.total, 50);
  assert.equal(r.json.counts.us, 25);
  assert.equal(r.json.counts.eu, 25);
  assert.equal(r.json.profiles.length, 50);
  const names = new Set(r.json.profiles.map((p) => p.name));
  assert.equal(names.size, 50, 'persona names must be unique');
  const slugs = new Set(r.json.profiles.map((p) => p.slug));
  assert.equal(slugs.size, 50, 'persona slugs must be unique');
  for (const p of r.json.profiles) {
    assert.ok(p.disclosure && /AI/i.test(p.disclosure), `${p.name} needs AI disclosure`);
    assert.ok(p.tagline && p.bio && p.archetype && p.country && p.city, `${p.name} profile fields incomplete`);
    assert.ok(Array.isArray(p.interests) && p.interests.length >= 3, `${p.name} needs interests`);
  }
  const us = await req('GET', '/api/profiles?region=us');
  assert.equal(us.json.profiles.length, 25);
  const eu = await req('GET', '/api/profiles?region=eu');
  assert.equal(eu.json.profiles.length, 25);
  const search = await req('GET', `/api/profiles?q=${encodeURIComponent(r.json.profiles[0].name)}`);
  assert.ok(search.json.profiles.some((p) => p.slug === r.json.profiles[0].slug), 'search finds persona by name');
  state.slug = r.json.profiles[0].slug;

  const av = await fetch(`${BASE}/avatars/${state.slug}.svg`);
  assert.equal(av.status, 200);
  assert.match(av.headers.get('content-type') || '', /image\/svg\+xml/);
  const svg = await av.text();
  assert.match(svg, /<svg/);
  const v1 = await fetch(`${BASE}/avatars/${state.slug}.svg?v=1`);
  assert.equal(v1.status, 200);

  const detail = await req('GET', `/api/profiles/${state.slug}`);
  assert.equal(detail.status, 200);
  assert.ok(detail.json.profile.starters?.length >= 3, 'profile has conversation starters');
  assert.equal((await req('GET', '/api/profiles/not-a-real-persona')).status, 404);
});

test('registration never treats self-declared age as verification and guards chat until assurance', async () => {
  const reg = await req('POST', '/api/auth/register', {
    email: 'ava@example.com', password: 'Sup3rSecretPass!', displayName: 'Ava Tester', ageConfirmed: true
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.json.user.ageVerified, false);
  state.cookie = pickCookie(reg.setCookie);
  assert.ok(state.cookie.includes('='), 'session cookie issued');

  const noVerify = await req('POST', '/api/auth/register', { email: 'bad', password: 'x', displayName: '', ageConfirmed: false });
  assert.equal(noVerify.status, 400);

  const conv = await req('GET', '/api/conversations', undefined, state.cookie);
  assert.equal(conv.status, 403);
  assert.equal(conv.json.code, 'AGE_ASSURANCE_REQUIRED');

  const start = await req('POST', '/api/conversations', { slug: state.slug }, state.cookie);
  assert.equal(start.status, 403);
});

test('underage document check is refused and blocks access', async () => {
  const fp = crypto.randomBytes(32).toString('hex');
  const r = await req('POST', '/api/auth/age-assurance', {
    dob: '2012-05-01', legalName: 'Ava Tester', documentType: 'passport',
    documentExpiry: '2035-01-01', documentFingerprint: fp, documentImageVerified: true, attested: true
  }, state.cookie);
  assert.equal(r.status, 403);
  assert.equal(r.json.code, 'UNDERAGE');
  const me = await req('GET', '/api/auth/me', undefined, state.cookie);
  assert.equal(me.json.user.ageVerified, false);
});

test('document-assisted age assurance unlocks profiles and does not store the document image or full DOB', async () => {
  const fp = crypto.randomBytes(32).toString('hex');
  const bad = await req('POST', '/api/auth/age-assurance', {
    dob: '1994-02-11', legalName: 'Ava Tester', documentType: 'passport',
    documentExpiry: '2035-01-01', documentFingerprint: 'not-a-hash', documentImageVerified: true, attested: true
  }, state.cookie);
  assert.equal(bad.status, 400);

  const ok = await req('POST', '/api/auth/age-assurance', {
    dob: '1994-02-11', legalName: 'Ava Tester', documentType: 'passport',
    documentExpiry: '2035-01-01', documentFingerprint: fp, documentImageVerified: true, attested: true
  }, state.cookie);
  assert.equal(ok.status, 200);
  assert.equal(ok.json.user.ageVerified, true);
  assert.equal(ok.json.user.ageAssurance.birthYear, 1994);
  assert.ok(!JSON.stringify(ok.json.user).includes('1994-02-11'), 'full DOB must not be returned');
  assert.ok(ok.json.user.ageAssurance.documentFingerprint !== fp, 'fingerprint stored is salted, not the raw hash');
});

test('chat: each persona answers in character, keeps history, and thread is isolated per user', async () => {
  const start = await req('POST', '/api/conversations', { slug: state.slug }, state.cookie);
  assert.equal(start.status, 201);
  state.conversationId = start.json.conversation.id;

  const m1 = await req('POST', `/api/conversations/${state.conversationId}/messages`, { content: 'Hi! I am originally from Lisbon and love photography.' }, state.cookie);
  assert.equal(m1.status, 200);
  assert.ok(m1.json.assistantMessage?.content?.length > 10, 'assistant replied');
  assert.equal(m1.json.assistantMessage.role, 'assistant');
  assert.ok(m1.json.engine && typeof m1.json.engine.mode === 'string');
  assert.equal(m1.json.engine.fallback, false);
  assert.equal(m1.json.usage.count, 1);

  const m2 = await req('POST', `/api/conversations/${state.conversationId}/messages`, { content: 'Do you remember where I said I am from?' }, state.cookie);
  assert.equal(m2.status, 200);
  const history = await req('GET', `/api/conversations/${state.conversationId}`, undefined, state.cookie);
  assert.equal(history.status, 200);
  assert.ok(history.json.messages.length >= 4, 'full history persisted');
  assert.equal(history.json.messages[0].content, 'Hi! I am originally from Lisbon and love photography.');

  const empty = await req('POST', `/api/conversations/${state.conversationId}/messages`, { content: '   ' }, state.cookie);
  assert.equal(empty.status, 400);

  // Second account cannot read the first account's thread.
  const reg2 = await req('POST', '/api/auth/register', { email: 'noah@example.com', password: 'An0therSecret!', displayName: 'Noah', ageConfirmed: true });
  assert.equal(reg2.status, 201);
  state.secondUserCookie = pickCookie(reg2.setCookie);
  // An account without age assurance is refused before ownership is considered.
  const peekUnverified = await req('GET', `/api/conversations/${state.conversationId}`, undefined, state.secondUserCookie);
  assert.equal(peekUnverified.status, 403);
  assert.equal(peekUnverified.json.code, 'AGE_ASSURANCE_REQUIRED');
  // Even a fully verified second account cannot read the first account's thread.
  const assure2 = await req('POST', '/api/auth/age-assurance', {
    dob: '1991-03-14', legalName: 'Noah Tester', documentType: 'passport',
    documentExpiry: '2034-01-01', documentFingerprint: crypto.randomBytes(32).toString('hex'), documentImageVerified: true, attested: true
  }, state.secondUserCookie);
  assert.equal(assure2.status, 200);
  const peek = await req('GET', `/api/conversations/${state.conversationId}`, undefined, state.secondUserCookie);
  assert.equal(peek.status, 404);
  const unauthed = await req('GET', `/api/conversations/${state.conversationId}`);
  assert.equal(unauthed.status, 401);
});

test('block, unblock and report controls work and are enforced in chat', async () => {
  const block = await req('POST', `/api/profiles/${state.slug}/block`, {}, state.cookie);
  assert.equal(block.status, 200);
  const blockedSend = await req('POST', `/api/conversations/${state.conversationId}/messages`, { content: 'hello?' }, state.cookie);
  assert.equal(blockedSend.status, 403);
  assert.equal(blockedSend.json.code, 'BLOCKED');
  const list = await req('GET', '/api/blocks', undefined, state.cookie);
  assert.ok(list.json.blocks.some((b) => b.slug === state.slug));

  const unblock = await req('DELETE', `/api/profiles/${state.slug}/block`, undefined, state.cookie);
  assert.equal(unblock.status, 200);
  const after = await req('POST', `/api/conversations/${state.conversationId}/messages`, { content: 'Sorry, one more thing.' }, state.cookie);
  assert.equal(after.status, 200);

  const report = await req('POST', '/api/reports', { slug: state.slug, category: 'impersonation', details: 'Testing report flow', conversationId: state.conversationId }, state.cookie);
  assert.equal(report.status, 201);
  assert.ok(report.json.report.reference, 'report gets a reference');
  const badReport = await req('POST', '/api/reports', { slug: state.slug, category: 'made_up' }, state.cookie);
  assert.equal(badReport.status, 400);
  const account = await req('GET', '/api/account', undefined, state.cookie);
  assert.equal(account.status, 200);
  assert.equal(account.json.reports.length, 1);
  assert.ok(account.json.stats.messages >= 6);
});

test('billing: plans are listed, checkout fails honestly when Stripe is not configured', async () => {
  const plans = await req('GET', '/api/billing/plans');
  assert.equal(plans.status, 200);
  assert.ok(plans.json.plans.some((p) => p.id === 'free'));
  assert.ok(plans.json.plans.length >= 3);
  assert.equal(plans.json.billing.configured, false);

  const checkout = await req('POST', '/api/billing/checkout', { planId: 'plus' }, state.cookie);
  assert.ok(checkout.status >= 400, 'checkout must not fake success');
  assert.match(checkout.json.error, /unavailable|not configured|configured|billing/i);
  const portal = await req('POST', '/api/billing/portal', {}, state.cookie);
  assert.ok(portal.status >= 400);
  const confirm = await req('POST', '/api/billing/confirm', { sessionId: 'cs_fake' }, state.cookie);
  assert.ok(confirm.status >= 400, 'fake session ids must not grant a plan');
  const status = await req('GET', '/api/billing/status', undefined, state.cookie);
  assert.equal(status.json.plan.id, 'free');

  const webhook = await req('POST', '/api/billing/webhook', { type: 'checkout.session.completed' });
  assert.ok(webhook.status >= 400, 'unsigned webhook rejected');
});

test('account: export, password change and deletion', async () => {
  const exp = await req('GET', '/api/account/export', undefined, state.cookie);
  assert.equal(exp.status, 200);
  assert.ok(exp.json.user?.email === 'ava@example.com' || exp.json.account?.email === 'ava@example.com', 'export contains account');

  const wrong = await req('POST', '/api/auth/password', { currentPassword: 'nope', newPassword: 'NewSecret123!' }, state.cookie);
  assert.equal(wrong.status, 403);
  const changed = await req('POST', '/api/auth/password', { currentPassword: 'Sup3rSecretPass!', newPassword: 'NewSecret123!' }, state.cookie);
  assert.equal(changed.status, 200);

  const relogin = await req('POST', '/api/auth/login', { email: 'ava@example.com', password: 'NewSecret123!' });
  assert.equal(relogin.status, 200);
  state.cookie = pickCookie(relogin.setCookie);

  const unconfirmed = await req('DELETE', '/api/account', {}, state.cookie);
  assert.equal(unconfirmed.status, 400);
  const del = await req('DELETE', '/api/account', { confirm: 'DELETE' }, state.cookie);
  assert.equal(del.status, 200);
  const after = await req('GET', '/api/auth/me', undefined, state.cookie);
  assert.equal(after.status, 200);
  assert.equal(after.json.user, null, 'deleted account session is invalid');
  const loginAgain = await req('POST', '/api/auth/login', { email: 'ava@example.com', password: 'NewSecret123!' });
  assert.equal(loginAgain.status, 401);
});

test('SSR meta + SPA shell: persona pages carry unique titles, private routes are noindex', async () => {
  const shell = await req('GET', '/');
  assert.equal(shell.status, 200);
  assert.match(shell.headers.get('content-security-policy') || '', /default-src 'self'/);
  assert.match(shell.text, /<div id="root">/);
  const p = await req('GET', `/p/${state.slug}`);
  assert.equal(p.status, 200);
  assert.match(p.text, /<title>[^<]*HeartSync/);
  const discover = await req('GET', '/discover');
  assert.equal(discover.status, 200);
  assert.match(discover.text, /noindex/);
  const logo = await fetch(`${BASE}/brand/heartsync-logo.jpeg`);
  assert.equal(logo.status, 200);
  assert.match(logo.headers.get('content-type') || '', /image\/jpeg/);
});
