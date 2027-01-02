/**
 * Paying-member entitlement for dream readings.
 *
 * Site plans: 月費 / 年費 / 終身.
 * - monthly: free readings while the paid month is active
 * - yearly: free readings while the paid year is active
 * - lifetime: free readings with no expiry
 *
 * Flask and the previous local user records store only `role=paid`.
 * They do not store billing cycle or expiry. When a stored plan exists, that
 * plan and its expiry decide entitlement. When no plan is stored, an account
 * already marked `role=paid` keeps free readings, because the plan cannot be
 * told apart. A member cannot activate a paid plan for themselves. Paid access
 * is recorded only after Stripe confirms payment, or by an admin.
 */

import { getDbPool } from './db';

export type MembershipPlan = 'monthly' | 'yearly' | 'lifetime';

export interface MembershipRecord {
  userId: string;
  email: string;
  plan: MembershipPlan;
  startedAt: number;
  expiresAt: number | null;
}

const memberships = new Map<string, MembershipRecord>();
let tablesReady = false;

function membershipKey(userId: string, email?: string) {
  return userId || String(email || '').trim().toLowerCase();
}

async function ensureTables() {
  const pool = getDbPool();
  if (!pool || tablesReady) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS dw_memberships (
        user_id VARCHAR(128) PRIMARY KEY,
        email VARCHAR(255),
        plan VARCHAR(32) NOT NULL,
        started_at TIMESTAMPTZ NOT NULL,
        expires_at TIMESTAMPTZ
      )
    `);
    tablesReady = true;
  } catch (err: any) {
    console.warn('Membership table init skipped:', err.message);
  }
}

function addMonths(from: number, months: number) {
  const date = new Date(from);
  date.setMonth(date.getMonth() + months);
  return date.getTime();
}

export function computeExpiry(plan: MembershipPlan, startedAt: number): number | null {
  if (plan === 'lifetime') return null;
  if (plan === 'yearly') return addMonths(startedAt, 12);
  return addMonths(startedAt, 1);
}

export function isMembershipActive(record: MembershipRecord | null | undefined, now = Date.now()): boolean {
  if (!record) return false;
  if (record.plan === 'lifetime') return true;
  if (record.expiresAt == null) return false;
  return now < record.expiresAt;
}

async function saveMembership(record: MembershipRecord) {
  memberships.set(membershipKey(record.userId, record.email), record);
  if (record.email) memberships.set(record.email.trim().toLowerCase(), record);
  const pool = getDbPool();
  if (pool) {
    await ensureTables();
    try {
      await pool.query(
        `INSERT INTO dw_memberships (user_id, email, plan, started_at, expires_at)
         VALUES ($1, $2, $3, TO_TIMESTAMP($4 / 1000.0), CASE WHEN $5::bigint IS NULL THEN NULL ELSE TO_TIMESTAMP($5 / 1000.0) END)
         ON CONFLICT (user_id) DO UPDATE
         SET email = EXCLUDED.email,
             plan = EXCLUDED.plan,
             started_at = EXCLUDED.started_at,
             expires_at = EXCLUDED.expires_at`,
        [record.userId, record.email, record.plan, record.startedAt, record.expiresAt]
      );
    } catch (err: any) {
      console.warn('Membership write fallback:', err.message);
    }
  }
}

export async function getMembership(userId: string, email?: string): Promise<MembershipRecord | null> {
  const key = membershipKey(userId, email);
  if (memberships.has(key)) return memberships.get(key)!;
  const emailKey = String(email || '').trim().toLowerCase();
  if (emailKey && memberships.has(emailKey)) return memberships.get(emailKey)!;

  const pool = getDbPool();
  if (pool) {
    await ensureTables();
    try {
      const res = await pool.query(
        'SELECT * FROM dw_memberships WHERE user_id = $1 OR LOWER(email) = $2 LIMIT 1',
        [userId, emailKey]
      );
      if (res.rows[0]) {
        const row = res.rows[0];
        const record: MembershipRecord = {
          userId: row.user_id,
          email: row.email || '',
          plan: row.plan,
          startedAt: new Date(row.started_at).getTime(),
          expiresAt: row.expires_at ? new Date(row.expires_at).getTime() : null,
        };
        memberships.set(record.userId, record);
        if (record.email) memberships.set(record.email.toLowerCase(), record);
        return record;
      }
    } catch (err: any) {
      console.warn('Membership read fallback:', err.message);
    }
  }
  return null;
}

export async function activateMembership(opts: {
  userId: string;
  email: string;
  plan: MembershipPlan;
}): Promise<MembershipRecord> {
  const startedAt = Date.now();
  const record: MembershipRecord = {
    userId: opts.userId,
    email: String(opts.email || '').trim().toLowerCase(),
    plan: opts.plan,
    startedAt,
    expiresAt: computeExpiry(opts.plan, startedAt),
  };
  await saveMembership(record);
  return record;
}

export function publicMembershipStatus(record: MembershipRecord | null) {
  const active = isMembershipActive(record);
  return {
    active,
    plan: record?.plan || null,
    started_at: record ? new Date(record.startedAt).toISOString() : null,
    expires_at: record?.expiresAt ? new Date(record.expiresAt).toISOString() : null,
    expiry_stored: Boolean(record && (record.plan === 'lifetime' || record.expiresAt != null)),
    free_readings: active,
  };
}
