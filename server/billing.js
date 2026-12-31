// Subscription plans and real Stripe integration (when STRIPE_SECRET_KEY is configured).
// Without credentials, checkout requests fail honestly with 503 — no simulated success states.
import crypto from 'node:crypto';
import { db, save } from './store.js';

export const PLANS = [
  {
    id: 'free',
    name: 'Spark',
    price: 0,
    cadence: 'forever',
    blurb: 'Everything you need to meet a few favourites.',
    features: ['Browse all 50 AI personalities', 'Up to 5 active conversations', '40 messages per day', 'Full age-assurance & safety tools'],
    limits: { activeThreads: 5, dailyMessages: 40 }
  },
  {
    id: 'plus',
    name: 'HeartSync Plus',
    price: 1499,
    cadence: 'per month',
    blurb: 'For people who like a longer conversation.',
    features: ['Unlimited conversations with all 50 characters', '300 messages per day', 'Long-term memory across conversations', 'Priority response times'],
    limits: { activeThreads: 50, dailyMessages: 300 },
    recommended: true
  },
  {
    id: 'premium',
    name: 'HeartSync Pro',
    price: 2999,
    cadence: 'per month',
    blurb: 'The full experience, without limits.',
    features: ['Unlimited messages, no daily cap', 'All Plus features', 'Deep memory & conversation recaps', 'Early access to new personalities and features'],
    limits: { activeThreads: 50, dailyMessages: Infinity }
  }
];

export function planById(id) {
  return PLANS.find((p) => p.id === id) || PLANS[0];
}

export function planPublic(plan) {
  return { id: plan.id, name: plan.name, priceCents: plan.price, cadence: plan.cadence, blurb: plan.blurb, features: plan.features, recommended: Boolean(plan.recommended), limits: { ...plan.limits, dailyMessages: Number.isFinite(plan.limits.dailyMessages) ? plan.limits.dailyMessages : null } };
}

export function billingStatus() {
  const secret = process.env.STRIPE_SECRET_KEY;
  return {
    configured: Boolean(secret),
    provider: 'stripe',
    mode: secret ? (secret.startsWith('sk_live') ? 'live' : 'test') : 'unconfigured',
    publishableCheckout: Boolean(secret),
    webhookConfigured: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
    missing: secret ? (process.env.STRIPE_WEBHOOK_SECRET ? [] : ['STRIPE_WEBHOOK_SECRET']) : ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET']
  };
}

async function stripeRequest(method, path, params, secret) {
  const body = new URLSearchParams();
  const append = (prefix, value) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) value.forEach((v, i) => append(`${prefix}[${i}]`, v));
    else if (typeof value === 'object') Object.entries(value).forEach(([k, v]) => append(`${prefix}[${k}]`, v));
    else body.append(prefix, String(value));
  };
  if (params) Object.entries(params).forEach(([k, v]) => append(k, v));
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(method === 'POST' ? { 'Idempotency-Key': crypto.randomUUID() } : {})
    },
    body: method === 'GET' ? undefined : body
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error?.message || `Stripe responded ${res.status}`);
    err.status = res.status;
    err.code = data?.error?.code;
    throw err;
  }
  return data;
}

export async function createCheckoutSession({ user, planId, originUrl }) {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) {
    const err = new Error('Payments are not configured on this deployment yet.');
    err.code = 'PAYMENTS_NOT_CONFIGURED';
    err.status = 503;
    throw err;
  }
  const plan = PLANS.find((p) => p.id === planId && p.id !== 'free');
  if (!plan) {
    const err = new Error('Choose a paid plan to continue.');
    err.code = 'INVALID_PLAN';
    err.status = 400;
    throw err;
  }
  let customerId = user.stripeCustomerId;
  if (!customerId) {
    const customer = await stripeRequest('POST', 'customers', { email: user.email, name: user.displayName, metadata: { heartsyncUserId: user.id } }, secret);
    customerId = customer.id;
    user.stripeCustomerId = customerId;
    save();
  }
  const priceEnv = plan.id === 'plus' ? process.env.STRIPE_PRICE_PLUS : process.env.STRIPE_PRICE_PREMIUM;
  const lineItem = priceEnv
    ? { price: priceEnv, quantity: 1 }
    : { price_data: { currency: 'usd', unit_amount: plan.price, recurring: { interval: 'month' }, product_data: { name: `HeartSync ${plan.name}` } }, quantity: 1 };
  const session = await stripeRequest('POST', 'checkout/sessions', {
    mode: 'subscription',
    customer: customerId,
    client_reference_id: user.id,
    line_items: [lineItem],
    allow_promotion_codes: true,
    success_url: `${originUrl}/upgrade?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${originUrl}/upgrade?checkout=cancelled`,
    metadata: { heartsyncUserId: user.id, planId: plan.id },
    subscription_data: { metadata: { heartsyncUserId: user.id, planId: plan.id } }
  }, secret);
  return { url: session.url, sessionId: session.id };
}

export async function createPortalSession({ user, originUrl }) {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) {
    const err = new Error('Payments are not configured on this deployment yet.');
    err.code = 'PAYMENTS_NOT_CONFIGURED';
    err.status = 503;
    throw err;
  }
  if (!user.stripeCustomerId) {
    const err = new Error('No billing account exists for this user yet.');
    err.code = 'NO_CUSTOMER';
    err.status = 400;
    throw err;
  }
  const portal = await stripeRequest('POST', 'billing_portal/sessions', { customer: user.stripeCustomerId, return_url: `${originUrl}/account` }, secret);
  return { url: portal.url };
}

function findUserByMetadata(userId, customerId) {
  if (userId && db.users[userId]) return db.users[userId];
  if (customerId) return Object.values(db.users).find((u) => u.stripeCustomerId === customerId) || null;
  return null;
}

function applySubscription(user, subscription) {
  const planId = subscription?.metadata?.planId || 'free';
  const active = ['active', 'trialing', 'past_due'].includes(subscription?.status);
  user.plan = active ? planId : 'free';
  user.subscription = {
    id: subscription?.id || null,
    status: subscription?.status || 'none',
    planId,
    currentPeriodEnd: subscription?.current_period_end ? new Date(subscription.current_period_end * 1000).toISOString() : null,
    updatedAt: new Date().toISOString()
  };
  save();
}

// Confirm a completed Checkout Session directly with Stripe (never trusts the redirect alone).
export async function syncCheckoutSession(sessionId, user) {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) {
    const err = new Error('Payments are not configured on this deployment yet.');
    err.code = 'PAYMENTS_NOT_CONFIGURED';
    err.status = 503;
    throw err;
  }
  const session = await stripeRequest('GET', `checkout/sessions/${encodeURIComponent(sessionId)}`, null, secret);
  const ownerId = session.client_reference_id || session.metadata?.heartsyncUserId;
  if (!user || ownerId !== user.id) {
    const err = new Error('This checkout does not belong to your account.');
    err.code = 'CHECKOUT_MISMATCH';
    err.status = 403;
    throw err;
  }
  if (session.status !== 'complete' || session.payment_status === 'unpaid') {
    return { status: session.status, plan: user.plan, subscriptionStatus: 'incomplete' };
  }
  const subscriptionId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id;
  if (subscriptionId) {
    const subscription = await stripeRequest('GET', `subscriptions/${subscriptionId}`, null, secret);
    if (!subscription.metadata?.planId && session.metadata?.planId) subscription.metadata = { ...subscription.metadata, planId: session.metadata.planId };
    if (subscription.customer && user.stripeCustomerId !== subscription.customer) user.stripeCustomerId = subscription.customer;
    applySubscription(user, subscription);
  }
  return { status: 'complete', plan: user.plan, subscriptionStatus: user.subscription?.status || 'active' };
}

// Verify Stripe webhook signature and normalise subscription events.
export function verifyWebhook(rawBody, signatureHeader) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    const err = new Error('Webhook signing secret is not configured.');
    err.code = 'WEBHOOK_NOT_CONFIGURED';
    err.status = 503;
    throw err;
  }
  const parts = Object.fromEntries((signatureHeader || '').split(',').map((p) => p.split('=')));
  const timestamp = Number(parts.t);
  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody.toString('utf8')}`).digest('hex');
  const received = parts.v1 || '';
  const ok = timestamp && received.length === expected.length && crypto.timingSafeEqual(Buffer.from(received), Buffer.from(expected));
  if (!ok || Date.now() - timestamp * 1000 > 5 * 60 * 1000) {
    const err = new Error('Invalid webhook signature.');
    err.code = 'INVALID_SIGNATURE';
    err.status = 400;
    throw err;
  }
  return JSON.parse(rawBody.toString('utf8'));
}

export function handleWebhookEvent(event) {
  const obj = event?.data?.object || {};
  if (event.type === 'checkout.session.completed') {
    const user = findUserByMetadata(obj.client_reference_id || obj.metadata?.heartsyncUserId, obj.customer);
    if (user && obj.metadata?.planId) {
      user.plan = obj.metadata.planId;
      user.stripeCustomerId = obj.customer || user.stripeCustomerId;
      user.subscription = { ...(user.subscription || {}), id: obj.subscription || null, status: 'active', planId: obj.metadata.planId, updatedAt: new Date().toISOString() };
      save();
    }
  } else if (event.type.startsWith('customer.subscription.')) {
    const user = findUserByMetadata(obj.metadata?.heartsyncUserId, obj.customer);
    if (user) applySubscription(user, obj);
  }
  return { received: true };
}
