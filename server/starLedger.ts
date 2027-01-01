/**
 * Server-side star-coin ledger for dream readings.
 *
 * Costs already defined on the site:
 * - preliminary / basic reading: 3 stars
 * - direct deep reading: 6 stars
 * - upgrade from preliminary to deep: +3 stars
 *
 * Non-paying members must have the required stars deducted before a reading
 * is returned. Active monthly, yearly, and lifetime members are handled by
 * the membership module and do not spend stars while entitled.
 */

import crypto from 'crypto';
import { getDbPool, getUsers, updateUserStars } from './db';

export const BASIC_STAR_COST = 3;
export const DEEP_STAR_COST = 6;
export const UPGRADE_STAR_COST = 3;

export interface StarWallet {
  userId: string;
  email: string;
  remaining: number;
  flaskStarsSeen: number | null;
  updatedAt: number;
}

export interface ReadingTicket {
  id: string;
  userId: string;
  dream: string;
  preliminaryText: string;
  retrievedSnippet: string;
  upgraded: boolean;
  createdAt: number;
}

const wallets = new Map<string, StarWallet>();
const tickets = new Map<string, ReadingTicket>();
const localSessions = new Map<string, { userId: string; email: string; expiresAt: number }>();

let tablesReady = false;

async function ensureTables() {
  const pool = getDbPool();
  if (!pool || tablesReady) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS dw_star_wallets (
        user_id VARCHAR(128) PRIMARY KEY,
        email VARCHAR(255),
        remaining INT NOT NULL DEFAULT 0,
        flask_stars_seen INT,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS dw_reading_tickets (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(128) NOT NULL,
        dream TEXT NOT NULL,
        preliminary_text TEXT NOT NULL,
        retrieved_snippet TEXT,
        upgraded BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    tablesReady = true;
  } catch (err: any) {
    console.warn('Star ledger table init skipped:', err.message);
  }
}

async function loadWallet(userId: string): Promise<StarWallet | null> {
  if (wallets.has(userId)) return wallets.get(userId)!;
  const pool = getDbPool();
  if (pool) {
    await ensureTables();
    try {
      const res = await pool.query('SELECT * FROM dw_star_wallets WHERE user_id = $1', [userId]);
      if (res.rows[0]) {
        const row = res.rows[0];
        const wallet: StarWallet = {
          userId: row.user_id,
          email: row.email || '',
          remaining: Number(row.remaining) || 0,
          flaskStarsSeen: row.flask_stars_seen == null ? null : Number(row.flask_stars_seen),
          updatedAt: Date.now(),
        };
        wallets.set(userId, wallet);
        return wallet;
      }
    } catch (err: any) {
      console.warn('Star wallet read fallback:', err.message);
    }
  }
  return null;
}

async function saveWallet(wallet: StarWallet) {
  wallet.updatedAt = Date.now();
  wallets.set(wallet.userId, wallet);
  const pool = getDbPool();
  if (pool) {
    await ensureTables();
    try {
      await pool.query(
        `INSERT INTO dw_star_wallets (user_id, email, remaining, flask_stars_seen, updated_at)
         VALUES ($1, $2, $3, $4, NOW())
         ON CONFLICT (user_id) DO UPDATE
         SET email = EXCLUDED.email,
             remaining = EXCLUDED.remaining,
             flask_stars_seen = EXCLUDED.flask_stars_seen,
             updated_at = NOW()`,
        [wallet.userId, wallet.email, wallet.remaining, wallet.flaskStarsSeen]
      );
    } catch (err: any) {
      console.warn('Star wallet write fallback:', err.message);
    }
  }
  try {
    await updateUserStars(wallet.userId, wallet.remaining);
  } catch {
    // Local dw_users may not contain Flask member ids.
  }
}

export async function syncWalletFromAuthoritativeStars(opts: {
  userId: string;
  email: string;
  stars: number;
  source: 'flask' | 'local';
}): Promise<StarWallet> {
  const stars = Math.max(0, Number(opts.stars) || 0);
  const existing = await loadWallet(opts.userId);
  if (!existing) {
    const created: StarWallet = {
      userId: opts.userId,
      email: opts.email,
      remaining: stars,
      flaskStarsSeen: opts.source === 'flask' ? stars : null,
      updatedAt: Date.now(),
    };
    await saveWallet(created);
    return created;
  }

  existing.email = opts.email || existing.email;
  if (opts.source === 'flask') {
    const seen = existing.flaskStarsSeen;
    if (seen == null) {
      existing.flaskStarsSeen = stars;
      if (existing.remaining > stars) existing.remaining = stars;
    } else if (stars > seen) {
      existing.remaining += stars - seen;
      existing.flaskStarsSeen = stars;
    } else {
      existing.flaskStarsSeen = stars;
    }
  }
  await saveWallet(existing);
  return existing;
}

export async function getRemainingStars(userId: string): Promise<number> {
  const wallet = await loadWallet(userId);
  return wallet ? wallet.remaining : 0;
}

export async function deductStars(userId: string, cost: number): Promise<{ ok: boolean; remaining: number; deducted: number }> {
  const wallet = await loadWallet(userId);
  if (!wallet || wallet.remaining < cost) {
    return { ok: false, remaining: wallet?.remaining ?? 0, deducted: 0 };
  }
  wallet.remaining -= cost;
  await saveWallet(wallet);
  return { ok: true, remaining: wallet.remaining, deducted: cost };
}

export async function refundStars(userId: string, amount: number): Promise<number> {
  const wallet = await loadWallet(userId);
  if (!wallet || amount <= 0) return wallet?.remaining ?? 0;
  wallet.remaining += amount;
  await saveWallet(wallet);
  return wallet.remaining;
}

export async function creditStars(userId: string, amount: number): Promise<number> {
  let wallet = await loadWallet(userId);
  if (!wallet) {
    const users = await getUsers();
    const local = users.find((u: any) => u.id === userId);
    wallet = {
      userId,
      email: local?.email || '',
      remaining: Number(local?.stars ?? 0),
      flaskStarsSeen: null,
      updatedAt: Date.now(),
    };
  }
  wallet.remaining += Math.max(0, amount);
  await saveWallet(wallet);
  return wallet.remaining;
}

export async function setRemainingStars(userId: string, stars: number, email = ''): Promise<number> {
  const wallet: StarWallet = {
    userId,
    email,
    remaining: Math.max(0, Number(stars) || 0),
    flaskStarsSeen: (await loadWallet(userId))?.flaskStarsSeen ?? null,
    updatedAt: Date.now(),
  };
  await saveWallet(wallet);
  return wallet.remaining;
}

export async function createReadingTicket(opts: {
  userId: string;
  dream: string;
  preliminaryText: string;
  retrievedSnippet: string;
}): Promise<ReadingTicket> {
  const ticket: ReadingTicket = {
    id: 'read_' + crypto.randomBytes(12).toString('hex'),
    userId: opts.userId,
    dream: opts.dream,
    preliminaryText: opts.preliminaryText,
    retrievedSnippet: opts.retrievedSnippet,
    upgraded: false,
    createdAt: Date.now(),
  };
  tickets.set(ticket.id, ticket);
  const pool = getDbPool();
  if (pool) {
    await ensureTables();
    try {
      await pool.query(
        `INSERT INTO dw_reading_tickets (id, user_id, dream, preliminary_text, retrieved_snippet, upgraded)
         VALUES ($1, $2, $3, $4, $5, FALSE)`,
        [ticket.id, ticket.userId, ticket.dream, ticket.preliminaryText, ticket.retrievedSnippet]
      );
    } catch (err: any) {
      console.warn('Reading ticket write fallback:', err.message);
    }
  }
  return ticket;
}

export async function getReadingTicket(id: string): Promise<ReadingTicket | null> {
  if (!id) return null;
  if (tickets.has(id)) return tickets.get(id)!;
  const pool = getDbPool();
  if (pool) {
    await ensureTables();
    try {
      const res = await pool.query('SELECT * FROM dw_reading_tickets WHERE id = $1', [id]);
      if (res.rows[0]) {
        const row = res.rows[0];
        const ticket: ReadingTicket = {
          id: row.id,
          userId: row.user_id,
          dream: row.dream,
          preliminaryText: row.preliminary_text,
          retrievedSnippet: row.retrieved_snippet || '',
          upgraded: Boolean(row.upgraded),
          createdAt: new Date(row.created_at).getTime(),
        };
        tickets.set(ticket.id, ticket);
        return ticket;
      }
    } catch (err: any) {
      console.warn('Reading ticket read fallback:', err.message);
    }
  }
  return null;
}

export async function markTicketUpgraded(id: string) {
  const ticket = await getReadingTicket(id);
  if (!ticket) return;
  ticket.upgraded = true;
  tickets.set(id, ticket);
  const pool = getDbPool();
  if (pool) {
    try {
      await pool.query('UPDATE dw_reading_tickets SET upgraded = TRUE WHERE id = $1', [id]);
    } catch (err: any) {
      console.warn('Reading ticket upgrade fallback:', err.message);
    }
  }
}

export function issueLocalSession(userId: string, email: string): string {
  const token = 'dwlocal.' + crypto.randomBytes(24).toString('hex');
  localSessions.set(token, { userId, email, expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 });
  return token;
}

export function readLocalSession(token: string): { userId: string; email: string } | null {
  const session = localSessions.get(token);
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    localSessions.delete(token);
    return null;
  }
  return { userId: session.userId, email: session.email };
}

export function readBearerToken(req: { headers: { authorization?: string } }): string {
  const header = String(req.headers.authorization || '');
  if (!header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}
