/**
 * Local checks for Stripe membership checkout.
 * Uses signed webhook payloads and does not call the live Stripe API
 * except where a dummy secret is expected to fail session creation.
 */

import { spawn, type ChildProcess } from 'child_process';
import Stripe from 'stripe';
import {
  fulfillPaidCheckout,
  inspectPaidCheckout,
  MEMBERSHIP_PLANS,
} from '../server/stripePayments';
import { getMembership, isMembershipActive } from '../server/membership';

const BASE = 'http://127.0.0.1:3000';
const WEBHOOK_SECRET = 'whsec_test_dreamwisdom_membership';

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

async function waitForServer(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/api/membership/status`);
      if (res.status === 401 || res.status === 200) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error('Server did not start');
}

async function login(email: string) {
  const res = await fetch(`${BASE}/api/auth/verify-code`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, code: '888888' }),
  });
  const data = await res.json();
  assert(res.ok && data.token, `login failed for ${email}: ${JSON.stringify(data)}`);
  return data as { token: string; user: { id: string; email: string; role: string } };
}

async function api(path: string, opts: { method?: string; token?: string; body?: unknown } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method: opts.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

function paidSession(opts: {
  id: string;
  userId: string;
  email: string;
  plan: 'monthly' | 'yearly' | 'lifetime';
  paymentIntent: string;
  paid?: boolean;
  amount?: number;
}) {
  const catalog = MEMBERSHIP_PLANS[opts.plan];
  return {
    id: opts.id,
    object: 'checkout.session',
    payment_status: opts.paid === false ? 'unpaid' : 'paid',
    status: 'complete',
    amount_total: opts.amount ?? catalog.unitAmount,
    currency: 'hkd',
    client_reference_id: opts.userId,
    payment_intent: opts.paymentIntent,
    metadata: {
      user_id: opts.userId,
      email: opts.email,
      plan: opts.plan,
    },
  };
}

async function postWebhook(event: unknown, secret = WEBHOOK_SECRET) {
  const payload = JSON.stringify(event);
  const signature = Stripe.webhooks.generateTestHeaderString({
    payload,
    secret,
  });
  const res = await fetch(`${BASE}/api/stripe/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Stripe-Signature': signature,
    },
    body: payload,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

async function runUnitChecks() {
  const unpaid = inspectPaidCheckout(
    paidSession({
      id: 'cs_unpaid',
      userId: 'user_unit',
      email: 'unit@example.com',
      plan: 'monthly',
      paymentIntent: 'pi_unpaid',
      paid: false,
    })
  );
  assert(!unpaid.ok && unpaid.reason === 'not_paid', 'unpaid checkout must not pass inspection');

  const wrongAmount = inspectPaidCheckout(
    paidSession({
      id: 'cs_amount',
      userId: 'user_unit',
      email: 'unit@example.com',
      plan: 'lifetime',
      paymentIntent: 'pi_amount',
      amount: 8900,
    })
  );
  assert(!wrongAmount.ok && wrongAmount.reason === 'amount_mismatch', 'wrong amount must not pass');

  const unpaidFulfill = await fulfillPaidCheckout(
    paidSession({
      id: 'cs_unit_unpaid',
      userId: 'user_unit_unpaid',
      email: 'unpaid@example.com',
      plan: 'yearly',
      paymentIntent: 'pi_unit_unpaid',
      paid: false,
    })
  );
  assert(!unpaidFulfill.activated, 'unpaid fulfillment must not activate');
  assert(!(await getMembership('user_unit_unpaid', 'unpaid@example.com')), 'unpaid member must stay ordinary');

  const first = await fulfillPaidCheckout(
    paidSession({
      id: 'cs_unit_paid',
      userId: 'user_unit_paid',
      email: 'paid-unit@example.com',
      plan: 'monthly',
      paymentIntent: 'pi_unit_paid',
    })
  );
  assert(first.activated && first.membership?.active, 'paid fulfillment must activate');
  const stored = await getMembership('user_unit_paid', 'paid-unit@example.com');
  const startedAt = stored?.startedAt;
  const second = await fulfillPaidCheckout(
    paidSession({
      id: 'cs_unit_paid',
      userId: 'user_unit_paid',
      email: 'paid-unit@example.com',
      plan: 'monthly',
      paymentIntent: 'pi_unit_paid',
    })
  );
  assert(second.alreadyActivated && !second.activated, 'same payment must not activate twice');
  const again = await getMembership('user_unit_paid', 'paid-unit@example.com');
  assert(again?.startedAt === startedAt, 'duplicate payment must not reset the membership start');
  assert(isMembershipActive(again), 'paid monthly membership must stay active');
  console.log('unit checks passed');
}

async function runHttpChecks() {
  const guestCheckout = await api('/api/membership/checkout', {
    method: 'POST',
    body: { plan: 'monthly' },
  });
  assert(guestCheckout.status === 401, 'guest checkout must require login');

  const member = await login(`stripe.member.${Date.now()}@example.com`);
  const selfActivate = await api('/api/membership/activate', {
    method: 'POST',
    token: member.token,
    body: { plan: 'monthly' },
  });
  assert(selfActivate.status === 403, 'member self-activate must stay forbidden');

  const checkout = await api('/api/membership/checkout', {
    method: 'POST',
    token: member.token,
    body: { plan: 'yearly' },
  });
  assert(checkout.status === 502 || checkout.status === 200, `checkout should reach Stripe or fail closed, got ${checkout.status}`);
  if (checkout.status === 200) {
    assert(String(checkout.json.checkout_url || '').includes('checkout.stripe.com'), 'checkout must return a Stripe URL');
    assert(checkout.json.amount_hkd === 549, 'yearly checkout must use HK$549');
    assert(checkout.json.currency === 'hkd', 'checkout currency must be HKD');
  }

  const missingSig = await fetch(`${BASE}/api/stripe/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'checkout.session.completed' }),
  });
  assert(missingSig.status === 400, 'webhook without signature must be rejected');

  const badSig = await postWebhook(
    { id: 'evt_bad', object: 'event', type: 'checkout.session.completed', data: { object: {} } },
    'whsec_wrong_secret'
  );
  assert(badSig.status === 400, 'webhook with the wrong secret must be rejected');

  const unpaidEvent = {
    id: 'evt_unpaid',
    object: 'event',
    type: 'checkout.session.completed',
    data: {
      object: paidSession({
        id: `cs_http_unpaid_${member.user.id}`,
        userId: member.user.id,
        email: member.user.email,
        plan: 'monthly',
        paymentIntent: `pi_http_unpaid_${member.user.id}`,
        paid: false,
      }),
    },
  };
  const unpaidHook = await postWebhook(unpaidEvent);
  assert(unpaidHook.status === 200, 'signed unpaid webhook should be accepted without upgrading');
  const afterUnpaid = await api('/api/membership/status', { token: member.token });
  assert(afterUnpaid.json?.membership?.active !== true, 'unpaid checkout must not upgrade the member');

  const paidEvent = {
    id: 'evt_paid',
    object: 'event',
    type: 'checkout.session.completed',
    data: {
      object: paidSession({
        id: `cs_http_paid_${member.user.id}`,
        userId: member.user.id,
        email: member.user.email,
        plan: 'yearly',
        paymentIntent: `pi_http_paid_${member.user.id}`,
      }),
    },
  };
  const paidHook = await postWebhook(paidEvent);
  assert(paidHook.status === 200, 'signed paid webhook should succeed');
  const afterPaid = await api('/api/membership/status', { token: member.token });
  assert(afterPaid.json?.membership?.active === true, 'paid webhook must upgrade the member');
  assert(afterPaid.json?.membership?.plan === 'yearly', 'paid webhook must record the yearly plan');
  const started = afterPaid.json?.membership?.started_at;

  const duplicate = await postWebhook(paidEvent);
  assert(duplicate.status === 200, 'duplicate webhook should be accepted');
  const afterDup = await api('/api/membership/status', { token: member.token });
  assert(afterDup.json?.membership?.started_at === started, 'duplicate webhook must not activate twice');

  const confirmRedirectOnly = await api('/api/membership/checkout/confirm', {
    method: 'POST',
    token: member.token,
    body: { session_id: 'cs_browser_redirect_only' },
  });
  assert(confirmRedirectOnly.status !== 200 || confirmRedirectOnly.json?.membership?.plan === 'yearly', 'confirm must ask Stripe, not trust a browser session id');

  const admin = await login('admin@dreamwisdom.com');
  const target = await login(`stripe.admin.target.${Date.now()}@example.com`);
  const adminActivate = await api('/api/membership/activate', {
    method: 'POST',
    token: admin.token,
    body: { plan: 'lifetime', user_id: target.user.id, email: target.user.email },
  });
  assert(adminActivate.status === 200, `admin activation must still work, got ${adminActivate.status} ${JSON.stringify(adminActivate.json)}`);
  const targetStatus = await api('/api/membership/status', { token: target.token });
  assert(targetStatus.json?.membership?.plan === 'lifetime', 'admin-activated lifetime plan must be stored');
  assert(targetStatus.json?.membership?.active === true, 'admin-activated lifetime plan must be active');

  console.log('http checks passed');
}

function startServer(env: NodeJS.ProcessEnv) {
  const child: ChildProcess = spawn('npx', ['tsx', 'server.ts'], {
    cwd: process.cwd(),
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  child.stdout?.on('data', (chunk) => process.stdout.write(chunk));
  child.stderr?.on('data', (chunk) => process.stderr.write(chunk));
  return child;
}

function stopServer(child: ChildProcess) {
  if (!child.pid) return;
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    child.kill('SIGTERM');
  }
}

async function runMissingKeyChecks() {
  const member = await login(`stripe.nokey.${Date.now()}@example.com`);
  const checkout = await api('/api/membership/checkout', {
    method: 'POST',
    token: member.token,
    body: { plan: 'monthly' },
  });
  assert(checkout.status === 503, `checkout without Stripe keys must fail closed, got ${checkout.status}`);
  const webhook = await fetch(`${BASE}/api/stripe/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert(webhook.status === 503, 'webhook without Stripe secrets must fail closed');
  console.log('missing-key checks passed');
}

async function main() {
  await runUnitChecks();

  const noKeyServer = startServer({
    ...process.env,
    STRIPE_SECRET_KEY: '',
    STRIPE_WEBHOOK_SECRET: '',
    APP_URL: BASE,
    NODE_ENV: 'development',
  });
  try {
    await waitForServer();
    await runMissingKeyChecks();
  } finally {
    stopServer(noKeyServer);
    await new Promise((resolve) => setTimeout(resolve, 800));
  }

  const child = startServer({
    ...process.env,
    STRIPE_SECRET_KEY: 'sk_test_dummy_dreamwisdom',
    STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
    APP_URL: BASE,
    NODE_ENV: 'development',
  });

  try {
    await waitForServer();
    await runHttpChecks();
  } finally {
    stopServer(child);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
