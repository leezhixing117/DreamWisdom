/**
 * Stripe Checkout for paid membership.
 *
 * A logged-in member is sent to Stripe Checkout. Membership is recorded only
 * after Stripe confirms the payment, either by a signed webhook or by this
 * server retrieving the Checkout Session from Stripe. A browser redirect alone
 * never grants paid access. The same Checkout Session can activate once.
 */

import type { Express, Request, Response } from 'express';
import Stripe from 'stripe';
import { getDbPool } from './db';
import {
  activateMembership,
  getMembership,
  publicMembershipStatus,
  type MembershipPlan,
} from './membership';
import { getRemainingStars } from './starLedger';

export const MEMBERSHIP_PLANS: Record<
  MembershipPlan,
  { amountHkd: number; unitAmount: number; label: string }
> = {
  monthly: { amountHkd: 89, unitAmount: 8900, label: 'DreamWisdom 月費會員' },
  yearly: { amountHkd: 549, unitAmount: 54900, label: 'DreamWisdom 年費會員' },
  lifetime: { amountHkd: 919, unitAmount: 91900, label: 'DreamWisdom 終身會員' },
};

export interface CheckoutSessionLike {
  id: string;
  payment_status?: string | null;
  status?: string | null;
  amount_total?: number | null;
  currency?: string | null;
  client_reference_id?: string | null;
  payment_intent?: string | { id?: string } | null;
  metadata?: Record<string, string> | null;
}

interface PaymentRecord {
  checkoutSessionId: string;
  paymentIntentId: string;
  userId: string;
  email: string;
  plan: MembershipPlan;
  amountTotal: number;
  currency: string;
  paymentStatus: string;
  activated: boolean;
}

const payments = new Map<string, PaymentRecord>();
const activatedPaymentIntents = new Set<string>();
let tablesReady = false;

type AnalysisUser = {
  id: string;
  email: string;
  role: string;
};

function stripeSecret() {
  return String(process.env.STRIPE_SECRET_KEY || '').trim();
}

function webhookSecret() {
  return String(process.env.STRIPE_WEBHOOK_SECRET || '').trim();
}

export function getStripeClient(): Stripe | null {
  const key = stripeSecret();
  if (!key) return null;
  return new Stripe(key);
}

export function isMembershipPlan(value: string): value is MembershipPlan {
  return value === 'monthly' || value === 'yearly' || value === 'lifetime';
}

function paymentIntentId(session: CheckoutSessionLike): string {
  const intent = session.payment_intent;
  if (!intent) return '';
  if (typeof intent === 'string') return intent;
  return String(intent.id || '');
}

async function ensurePaymentTable() {
  const pool = getDbPool();
  if (!pool || tablesReady) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS dw_stripe_payments (
        checkout_session_id VARCHAR(255) PRIMARY KEY,
        payment_intent_id VARCHAR(255),
        user_id VARCHAR(128) NOT NULL,
        email VARCHAR(255),
        plan VARCHAR(32) NOT NULL,
        amount_total INT,
        currency VARCHAR(8),
        payment_status VARCHAR(32),
        activated BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        activated_at TIMESTAMPTZ
      )
    `);
    await pool.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS dw_stripe_payments_intent_uidx
      ON dw_stripe_payments (payment_intent_id)
      WHERE payment_intent_id IS NOT NULL AND payment_intent_id <> ''
    `);
    tablesReady = true;
  } catch (err: any) {
    console.warn('Stripe payment table init skipped:', err.message);
  }
}

async function readPayment(sessionId: string): Promise<PaymentRecord | null> {
  if (payments.has(sessionId)) return payments.get(sessionId)!;
  const pool = getDbPool();
  if (!pool) return null;
  await ensurePaymentTable();
  try {
    const res = await pool.query(
      'SELECT * FROM dw_stripe_payments WHERE checkout_session_id = $1 LIMIT 1',
      [sessionId]
    );
    const row = res.rows[0];
    if (!row) return null;
    const record: PaymentRecord = {
      checkoutSessionId: row.checkout_session_id,
      paymentIntentId: row.payment_intent_id || '',
      userId: row.user_id,
      email: row.email || '',
      plan: row.plan,
      amountTotal: Number(row.amount_total || 0),
      currency: row.currency || '',
      paymentStatus: row.payment_status || '',
      activated: Boolean(row.activated),
    };
    payments.set(sessionId, record);
    if (record.activated && record.paymentIntentId) {
      activatedPaymentIntents.add(record.paymentIntentId);
    }
    return record;
  } catch (err: any) {
    console.warn('Stripe payment read fallback:', err.message);
    return payments.get(sessionId) || null;
  }
}

async function writePayment(record: PaymentRecord) {
  payments.set(record.checkoutSessionId, record);
  if (record.activated && record.paymentIntentId) {
    activatedPaymentIntents.add(record.paymentIntentId);
  }
  const pool = getDbPool();
  if (!pool) return;
  await ensurePaymentTable();
  try {
    await pool.query(
      `INSERT INTO dw_stripe_payments (
         checkout_session_id, payment_intent_id, user_id, email, plan,
         amount_total, currency, payment_status, activated, activated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CASE WHEN $9 THEN NOW() ELSE NULL END)
       ON CONFLICT (checkout_session_id) DO UPDATE
       SET payment_intent_id = EXCLUDED.payment_intent_id,
           payment_status = EXCLUDED.payment_status,
           activated = dw_stripe_payments.activated OR EXCLUDED.activated,
           activated_at = COALESCE(dw_stripe_payments.activated_at, EXCLUDED.activated_at)`,
      [
        record.checkoutSessionId,
        record.paymentIntentId || null,
        record.userId,
        record.email,
        record.plan,
        record.amountTotal,
        record.currency,
        record.paymentStatus,
        record.activated,
      ]
    );
  } catch (err: any) {
    console.warn('Stripe payment write fallback:', err.message);
  }
}

async function paymentIntentAlreadyUsed(intentId: string, sessionId: string) {
  if (!intentId) return false;
  if (activatedPaymentIntents.has(intentId)) {
    const existing = [...payments.values()].find(
      (row) => row.paymentIntentId === intentId && row.activated
    );
    return !existing || existing.checkoutSessionId !== sessionId;
  }
  const pool = getDbPool();
  if (!pool) return false;
  await ensurePaymentTable();
  try {
    const res = await pool.query(
      `SELECT checkout_session_id FROM dw_stripe_payments
       WHERE payment_intent_id = $1 AND activated = TRUE LIMIT 1`,
      [intentId]
    );
    const found = res.rows[0]?.checkout_session_id;
    return Boolean(found && found !== sessionId);
  } catch {
    return false;
  }
}

export function inspectPaidCheckout(session: CheckoutSessionLike): {
  ok: boolean;
  reason?: string;
  plan?: MembershipPlan;
  userId?: string;
  email?: string;
} {
  const plan = String(session.metadata?.plan || '');
  const userId = String(session.metadata?.user_id || session.client_reference_id || '').trim();
  const email = String(session.metadata?.email || '').trim().toLowerCase();
  if (!session.id) return { ok: false, reason: 'missing_session' };
  if (!isMembershipPlan(plan)) return { ok: false, reason: 'unknown_plan' };
  if (!userId) return { ok: false, reason: 'missing_member' };
  if (session.payment_status !== 'paid') return { ok: false, reason: 'not_paid' };
  if (session.status && session.status !== 'complete') return { ok: false, reason: 'not_complete' };
  const expected = MEMBERSHIP_PLANS[plan];
  if (Number(session.amount_total) !== expected.unitAmount) {
    return { ok: false, reason: 'amount_mismatch' };
  }
  if (String(session.currency || '').toLowerCase() !== 'hkd') {
    return { ok: false, reason: 'currency_mismatch' };
  }
  return { ok: true, plan, userId, email };
}

export async function fulfillPaidCheckout(session: CheckoutSessionLike): Promise<{
  activated: boolean;
  alreadyActivated: boolean;
  reason?: string;
  membership?: ReturnType<typeof publicMembershipStatus>;
}> {
  const inspected = inspectPaidCheckout(session);
  if (!inspected.ok || !inspected.plan || !inspected.userId) {
    await writePayment({
      checkoutSessionId: session.id || `unknown_${Date.now()}`,
      paymentIntentId: paymentIntentId(session),
      userId: inspected.userId || '',
      email: inspected.email || '',
      plan: (inspected.plan || 'monthly') as MembershipPlan,
      amountTotal: Number(session.amount_total || 0),
      currency: String(session.currency || ''),
      paymentStatus: String(session.payment_status || 'unpaid'),
      activated: false,
    });
    return { activated: false, alreadyActivated: false, reason: inspected.reason };
  }

  const existing = await readPayment(session.id);
  if (existing?.activated) {
    const membership = await getMembership(existing.userId, existing.email);
    return {
      activated: false,
      alreadyActivated: true,
      membership: publicMembershipStatus(membership),
    };
  }

  const intentId = paymentIntentId(session);
  if (await paymentIntentAlreadyUsed(intentId, session.id)) {
    return { activated: false, alreadyActivated: true, reason: 'payment_already_used' };
  }

  const record = await activateMembership({
    userId: inspected.userId,
    email: inspected.email || '',
    plan: inspected.plan,
  });
  await writePayment({
    checkoutSessionId: session.id,
    paymentIntentId: intentId,
    userId: inspected.userId,
    email: inspected.email || '',
    plan: inspected.plan,
    amountTotal: Number(session.amount_total || 0),
    currency: String(session.currency || '').toLowerCase(),
    paymentStatus: 'paid',
    activated: true,
  });
  return {
    activated: true,
    alreadyActivated: false,
    membership: publicMembershipStatus(record),
  };
}

function publicBaseUrl(req: Request) {
  const configured = String(process.env.APP_URL || '').trim().replace(/\/$/, '');
  if (configured) return configured;
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

function unauthorized(res: Response) {
  return res.status(401).json({
    success: false,
    error: 'login_required',
    message: '請先登入，然後再選擇付費方案。',
  });
}

export function registerStripePaymentRoutes(
  app: Express,
  resolveUser: (req: Request) => Promise<AnalysisUser | null>
) {
  app.post('/api/membership/checkout', async (req, res) => {
    const user = await resolveUser(req);
    if (!user) return unauthorized(res);
    const plan = String(req.body?.plan || '') as MembershipPlan;
    if (!isMembershipPlan(plan)) {
      return res.status(400).json({ success: false, message: '請選擇月費、年費或終身方案。' });
    }
    const stripe = getStripeClient();
    if (!stripe) {
      return res.status(503).json({
        success: false,
        error: 'stripe_not_configured',
        message: '付款服務尚未設定。請稍後再試或聯絡管理員。',
      });
    }
    try {
      const catalog = MEMBERSHIP_PLANS[plan];
      const base = publicBaseUrl(req);
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        currency: 'hkd',
        customer_email: user.email || undefined,
        client_reference_id: user.id,
        metadata: {
          user_id: user.id,
          email: user.email,
          plan,
        },
        payment_intent_data: {
          metadata: {
            user_id: user.id,
            email: user.email,
            plan,
          },
        },
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'hkd',
              unit_amount: catalog.unitAmount,
              product_data: { name: catalog.label },
            },
          },
        ],
        success_url: `${base}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${base}/?checkout=cancel`,
      });
      if (!session.url) {
        return res.status(502).json({ success: false, message: '未能建立 Stripe 付款頁面。' });
      }
      return res.json({
        success: true,
        checkout_url: session.url,
        session_id: session.id,
        plan,
        amount_hkd: catalog.amountHkd,
        currency: 'hkd',
      });
    } catch (err: any) {
      console.warn('Stripe checkout create failed:', err?.message || err);
      return res.status(502).json({
        success: false,
        message: '未能開始 Stripe 付款，請稍後再試。',
      });
    }
  });

  app.post('/api/membership/checkout/confirm', async (req, res) => {
    const user = await resolveUser(req);
    if (!user) return unauthorized(res);
    const sessionId = String(req.body?.session_id || req.body?.sessionId || '').trim();
    if (!sessionId) {
      return res.status(400).json({ success: false, message: '缺少付款編號。' });
    }
    const stripe = getStripeClient();
    if (!stripe) {
      return res.status(503).json({
        success: false,
        error: 'stripe_not_configured',
        message: '付款服務尚未設定，未能向 Stripe 確認付款。',
      });
    }
    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      const ownerId = String(session.metadata?.user_id || session.client_reference_id || '');
      const ownerEmail = String(session.metadata?.email || '').trim().toLowerCase();
      if (ownerId !== user.id && ownerEmail !== user.email) {
        return res.status(403).json({
          success: false,
          message: '這筆付款不屬於目前登入的會員。',
        });
      }
      const result = await fulfillPaidCheckout(session);
      const membership = await getMembership(user.id, user.email);
      return res.json({
        success: true,
        paid: session.payment_status === 'paid',
        activated: result.activated,
        already_activated: result.alreadyActivated,
        reason: result.reason || null,
        membership: publicMembershipStatus(membership),
        remaining_stars: await getRemainingStars(user.id),
      });
    } catch (err: any) {
      console.warn('Stripe checkout confirm failed:', err?.message || err);
      return res.status(502).json({
        success: false,
        message: '未能向 Stripe 確認這筆付款。',
      });
    }
  });
}

export async function handleStripeWebhook(req: Request, res: Response) {
  const stripe = getStripeClient();
  const secret = webhookSecret();
  if (!stripe || !secret) {
    return res.status(503).json({
      success: false,
      error: 'stripe_not_configured',
      message: 'Stripe webhook 尚未設定。',
    });
  }
  const signature = String(req.headers['stripe-signature'] || '');
  if (!signature) {
    return res.status(400).json({ success: false, message: '缺少 Stripe 簽名。' });
  }
  let event: Stripe.Event;
  try {
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(String(req.body || ''), 'utf8');
    event = stripe.webhooks.constructEvent(rawBody, signature, secret);
  } catch (err: any) {
    console.warn('Stripe webhook signature rejected:', err?.message || err);
    return res.status(400).json({ success: false, message: 'Stripe 簽名驗證失敗。' });
  }

  try {
    if (
      event.type === 'checkout.session.completed' ||
      event.type === 'checkout.session.async_payment_succeeded'
    ) {
      const session = event.data.object as Stripe.Checkout.Session;
      await fulfillPaidCheckout(session);
    } else if (
      event.type === 'checkout.session.async_payment_failed' ||
      event.type === 'checkout.session.expired'
    ) {
      const session = event.data.object as Stripe.Checkout.Session;
      await fulfillPaidCheckout({
        ...session,
        payment_status: session.payment_status || 'unpaid',
      });
    }
    return res.json({ received: true });
  } catch (err: any) {
    console.warn('Stripe webhook handling failed:', err?.message || err);
    return res.status(500).json({ success: false, message: 'Webhook 處理失敗。' });
  }
}
