import type { Express, Request, Response } from 'express';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { getUsers } from './db';
import {
  assembleDreamMasterPrompt,
  compressSummaryForFollowup,
  executeSqlRetrieval,
  generateFallbackMasterAnalysis,
  postProcessAndFilterAnalysis,
  preprocessDreamText,
} from './dreamMaster';
import { generateBasicDatabaseReading } from './basicDreamReading';
import {
  activateMembership,
  getMembership,
  isMembershipActive,
  publicMembershipStatus,
  type MembershipPlan,
} from './membership';
import {
  BASIC_STAR_COST,
  DEEP_STAR_COST,
  UPGRADE_STAR_COST,
  createReadingTicket,
  deductStars,
  getReadingTicket,
  getRemainingStars,
  issueLocalSession,
  markTicketUpgraded,
  readBearerToken,
  readLocalSession,
  refundStars,
  setRemainingStars,
  syncWalletFromAuthoritativeStars,
  creditStars,
} from './starLedger';
import {
  getAdWatchSession,
  markAdWatchCredited,
  startAdWatchSession,
} from './adWatchSessions';
import { getDbPool } from './db';

const FLASK_API_BASE = 'https://dream-api-gfrb.onrender.com/api';

export interface AnalysisUser {
  id: string;
  email: string;
  role: string;
  stars: number;
  source: 'flask' | 'local';
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function withTimeout<T>(promise: Promise<T>, ms: number, fallbackValue: T): Promise<T> {
  let timer: any;
  const timeoutPromise = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallbackValue), ms);
  });
  return Promise.race([promise, timeoutPromise]).then((result) => {
    clearTimeout(timer);
    return result;
  });
}

export async function fetchFlaskMe(token: string): Promise<AnalysisUser | null> {
  if (!token || token.startsWith('dwlocal.')) return null;
  try {
    const upstream = await fetch(`${FLASK_API_BASE}/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!upstream.ok) return null;
    const data: any = await upstream.json();
    const user = data.user || data;
    const id = String(user._id || user.id || '');
    const email = String(user.email || '').trim().toLowerCase();
    if (!id && !email) return null;
    return {
      id: id || email,
      email,
      role: String(user.role || 'free'),
      stars: Number(user.star_coins ?? user.stars ?? 0),
      source: 'flask',
    };
  } catch {
    return null;
  }
}

export async function resolveAnalysisUser(req: Request): Promise<AnalysisUser | null> {
  const token = readBearerToken(req);
  if (!token) return null;

  const local = readLocalSession(token);
  if (local) {
    const users = await getUsers();
    const found = users.find((u: any) => u.id === local.userId || u.email?.toLowerCase() === local.email);
    const walletStars = await getRemainingStars(local.userId);
    return {
      id: local.userId,
      email: local.email,
      role: found?.role || 'free',
      stars: walletStars || Number(found?.stars ?? 0),
      source: 'local',
    };
  }

  const flaskUser = await fetchFlaskMe(token);
  if (!flaskUser) return null;
  const wallet = await syncWalletFromAuthoritativeStars({
    userId: flaskUser.id,
    email: flaskUser.email,
    stars: flaskUser.stars,
    source: 'flask',
  });
  return { ...flaskUser, stars: wallet.remaining };
}

export async function applyLedgerToAuthPayload(payload: any): Promise<any> {
  if (!payload || typeof payload !== 'object') return payload;
  const user = payload.user || payload;
  const id = String(user._id || user.id || '');
  const email = String(user.email || payload.email || '').trim().toLowerCase();
  if (!id && !email) return payload;
  const stars = Number(user.star_coins ?? user.stars ?? payload.star_coins ?? 0);
  const wallet = await syncWalletFromAuthoritativeStars({
    userId: id || email,
    email,
    stars,
    source: 'flask',
  });
  const stored = await getMembership(id || email, email);
  const membership = stored
    ? publicMembershipStatus(stored)
    : {
        ...publicMembershipStatus(null),
        active: isLegacyPaidRole(user.role),
        free_readings: isLegacyPaidRole(user.role),
      };
  const roleNorm = normalizeMemberRole(user.role);
  let nextRole = user.role;
  if (roleNorm !== 'admin' && roleNorm !== 'super_admin') {
    if (membership.active) nextRole = 'paid';
    else if (stored && isLegacyPaidRole(user.role)) nextRole = 'free';
  }
  const adjustedUser = {
    ...user,
    role: nextRole,
    stars: wallet.remaining,
    star_coins: wallet.remaining,
    membership_plan: membership.plan,
    membership_expires_at: membership.expires_at,
    membership_active: membership.active,
  };
  const next = { ...payload, star_coins: wallet.remaining, user: adjustedUser };
  if (payload.stars != null) next.stars = wallet.remaining;
  return next;
}

function normalizeMemberRole(role?: string) {
  return String(role || '').trim().toLowerCase();
}

function isAdminRole(role?: string) {
  const normalized = normalizeMemberRole(role);
  return normalized === 'admin' || normalized === 'super_admin';
}

function isLegacyPaidRole(role?: string) {
  return normalizeMemberRole(role) === 'paid';
}

async function entitlementFor(user: AnalysisUser) {
  const membership = await getMembership(user.id, user.email);
  if (membership) {
    const active = isMembershipActive(membership);
    return {
      membership,
      active,
      status: {
        ...publicMembershipStatus(membership),
        recognized_as: active ? 'stored_plan' : 'expired_stored_plan',
        legacy_paid_role: false,
      },
    };
  }

  // Existing paid accounts have role=paid but no stored plan or expiry.
  // Keep their free readings until a plan can actually be identified.
  if (isLegacyPaidRole(user.role)) {
    return {
      membership: null,
      active: true,
      status: {
        active: true,
        plan: null,
        started_at: null,
        expires_at: null,
        expiry_stored: false,
        free_readings: true,
        recognized_as: 'legacy_paid_role',
        legacy_paid_role: true,
      },
    };
  }

  return {
    membership: null,
    active: false,
    status: {
      ...publicMembershipStatus(null),
      recognized_as: 'ordinary_member',
      legacy_paid_role: false,
    },
  };
}

async function chargeForReading(user: AnalysisUser, cost: number) {
  const entitled = await entitlementFor(user);
  if (entitled.active) {
    return {
      ok: true,
      deducted: 0,
      remaining: await getRemainingStars(user.id),
      membership: entitled.status,
      exempt: true,
    };
  }
  const result = await deductStars(user.id, cost);
  return {
    ok: result.ok,
    deducted: result.deducted,
    remaining: result.remaining,
    membership: entitled.status,
    exempt: false,
  };
}

function unauthorized(res: Response) {
  return res.status(401).json({
    success: false,
    error: 'login_required',
    message: '請先登入。非收費會員需要先觀看廣告賺取星星幣，並成功扣除星星幣後先會解夢。',
  });
}

function insufficient(res: Response, remaining: number, cost: number) {
  return res.status(402).json({
    success: false,
    error: 'insufficient_stars',
    message: `星星幣不足。今次需要 ${cost} 顆星星幣，你而家有 ${remaining} 顆。請先觀看廣告賺取星星幣。`,
    remaining_stars: remaining,
    stars_required: cost,
    model_called: false,
  });
}

export function registerDreamAnalysisRoutes(app: Express, rateLimiter: any) {
  app.get('/api/membership/status', async (req, res) => {
    const user = await resolveAnalysisUser(req);
    if (!user) return unauthorized(res);
    const entitled = await entitlementFor(user);
    return res.json({
      success: true,
      remaining_stars: await getRemainingStars(user.id),
      membership: entitled.status,
    });
  });

  app.post('/api/membership/activate', async (req, res) => {
    const actor = await resolveAnalysisUser(req);
    if (!actor) return unauthorized(res);
    if (!isAdminRole(actor.role)) {
      return res.status(403).json({
        success: false,
        error: 'payment_or_admin_required',
        message: '會員不能自行開通付費方案。請完成 Stripe 付款，或由管理員記錄月費、年費或終身方案。',
      });
    }
    const plan = String(req.body?.plan || '') as MembershipPlan;
    if (!['monthly', 'yearly', 'lifetime'].includes(plan)) {
      return res.status(400).json({ success: false, message: '請選擇月費、年費或終身方案。' });
    }
    const targetId = String(req.body?.user_id || req.body?.userId || '').trim();
    const targetEmail = String(req.body?.email || '').trim().toLowerCase();
    if (!targetId && !targetEmail) {
      return res.status(400).json({ success: false, message: '管理員開通方案時需要指定會員。' });
    }
    const record = await activateMembership({
      userId: targetId || targetEmail,
      email: targetEmail,
      plan,
    });
    return res.json({
      success: true,
      membership: publicMembershipStatus(record),
      remaining_stars: await getRemainingStars(record.userId),
    });
  });

  app.post('/api/dream/earn-star', async (_req, res) => {
    return res.status(410).json({
      success: false,
      error: 'watch_session_required',
      credited: 0,
      message: '未開始廣告觀看時段，不能增加星星幣。',
    });
  });

  app.post('/api/dream/ad-watch/start', async (req, res) => {
    const user = await resolveAnalysisUser(req);
    if (!user) return unauthorized(res);
    const adId = String(req.body?.ad_id || req.body?.adId || '').trim();
    const session = startAdWatchSession(user.id, adId);
    if (!session) {
      return res.status(400).json({
        success: false,
        error: 'unknown_ad',
        message: '找不到這則廣告的規定觀看時間，未能開始觀看時段。',
      });
    }
    return res.json({
      success: true,
      session_id: session.id,
      ad_id: session.adId,
      duration_seconds: session.durationSeconds,
      started_at: new Date(session.startedAt).toISOString(),
    });
  });

  app.post('/api/dream/ad-watch/complete', async (req, res) => {
    const user = await resolveAnalysisUser(req);
    if (!user) return unauthorized(res);
    const sessionId = String(req.body?.session_id || req.body?.sessionId || '').trim();
    if (!sessionId) {
      return res.status(400).json({
        success: false,
        error: 'watch_session_required',
        credited: 0,
        message: '未開始廣告觀看時段，不能增加星星幣。',
      });
    }
    const session = getAdWatchSession(sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        error: 'watch_session_missing',
        credited: 0,
        message: '找不到這個廣告觀看時段。',
      });
    }
    if (session.userId !== user.id) {
      return res.status(403).json({
        success: false,
        error: 'watch_session_owner_mismatch',
        credited: 0,
        message: '這個廣告觀看時段不屬於目前會員。',
      });
    }
    if (session.credited) {
      return res.status(409).json({
        success: false,
        error: 'watch_session_already_credited',
        credited: 0,
        message: '這個廣告觀看時段已經領取過星星幣。',
      });
    }
    const elapsedMs = Date.now() - session.startedAt;
    if (elapsedMs < session.durationSeconds * 1000) {
      return res.status(425).json({
        success: false,
        error: 'watch_session_too_early',
        credited: 0,
        remaining_seconds: Math.ceil((session.durationSeconds * 1000 - elapsedMs) / 1000),
        message: '廣告規定觀看時間未到，不能領取星星幣。',
      });
    }
    markAdWatchCredited(session.id);
    const remaining = await creditStars(user.id, 1);
    return res.json({
      success: true,
      credited: 1,
      remaining_stars: remaining,
      session_id: session.id,
    });
  });

  app.post('/api/dream/basic-analyze', rateLimiter, async (req, res) => {
    const user = await resolveAnalysisUser(req);
    if (!user) return unauthorized(res);

    const rawDream = req.body?.user_dream || req.body?.dreamContent || req.body?.dream || '';
    const preprocessed = preprocessDreamText(rawDream);
    if (!preprocessed.isValid) {
      return res.status(400).json({
        success: false,
        error: 'insufficient_text',
        message: preprocessed.errorMessage,
        model_called: false,
      });
    }

    const charge = await chargeForReading(user, BASIC_STAR_COST);
    if (!charge.ok) return insufficient(res, charge.remaining, BASIC_STAR_COST);

    try {
      const retrieved = await executeSqlRetrieval(preprocessed.cleanedText, getDbPool());
      const analysisText = generateBasicDatabaseReading(preprocessed.cleanedText, retrieved);
      const ticket = await createReadingTicket({
        userId: user.id,
        dream: preprocessed.cleanedText,
        preliminaryText: analysisText,
        retrievedSnippet: retrieved.formattedSnippet,
      });

      console.info('[dream-basic]', {
        user: user.id,
        source: 'database',
        model_called: false,
        stars_deducted: charge.deducted,
        membership_exempt: charge.exempt,
        symbols: retrieved.symbols.length,
      });

      return res.json({
        success: true,
        analysis_text: analysisText,
        report: analysisText,
        cleaned_dream: preprocessed.cleanedText,
        reading_id: ticket.id,
        source: 'database',
        model_called: false,
        stars_deducted: charge.deducted,
        remaining_stars: charge.remaining,
        membership: charge.membership,
        retrieved_data_used: retrieved.formattedSnippet,
        retrieved_counts: {
          symbols: retrieved.symbols.length,
          themes: retrieved.themes.length,
          books_and_rules: retrieved.booksAndRules.length,
        },
        disclaimer: '本工具提供啟發思考的心理角度解讀，不是絕對答案，最終感受由你自己判斷',
      });
    } catch (err: any) {
      if (charge.deducted > 0) await refundStars(user.id, charge.deducted);
      console.error('Basic analyze error:', err);
      return res.status(500).json({ success: false, error: 'Internal server error', model_called: false });
    }
  });

  const runDeepAnalyze = async (req: Request, res: Response) => {
    const user = await resolveAnalysisUser(req);
    if (!user) return unauthorized(res);

    const readingId = String(req.body?.reading_id || req.body?.preliminary_reading_id || '');
    const ticket = readingId ? await getReadingTicket(readingId) : null;
    const ticketOwned = Boolean(ticket && ticket.userId === user.id);
    const upgrade = Boolean(ticketOwned && ticket && !ticket.upgraded);
    const cost = upgrade ? UPGRADE_STAR_COST : DEEP_STAR_COST;

    const rawDream = req.body?.user_dream || req.body?.dreamContent || req.body?.dream || ticket?.dream || '';
    const preprocessed = preprocessDreamText(rawDream);
    if (!preprocessed.isValid) {
      return res.status(400).json({
        success: false,
        error: 'insufficient_text',
        message: preprocessed.errorMessage,
        model_called: false,
      });
    }

    const preliminary =
      (ticketOwned && ticket?.preliminaryText) ||
      String(req.body?.preliminary_interpretation || req.body?.preliminary || '').trim();

    if (upgrade && ticket && ticket.dream && ticket.dream !== preprocessed.cleanedText) {
      // Keep the paid preliminary attached even if the guest added quiz answers.
    }

    const charge = await chargeForReading(user, cost);
    if (!charge.ok) return insufficient(res, charge.remaining, cost);

    try {
      const retrieved = await executeSqlRetrieval(preprocessed.cleanedText, getDbPool());
      const retrievedData = retrieved.formattedSnippet;
      const preliminaryText =
        preliminary ||
        generateBasicDatabaseReading(preprocessed.cleanedText, retrieved);

      const { systemInstruction, contents } = assembleDreamMasterPrompt(
        retrievedData,
        preprocessed.cleanedText,
        req.body?.user_context,
        req.body?.follow_up,
        preliminaryText
      );

      const ai = getGeminiClient();
      let analysisText = '';
      let source: 'gemini' | 'fallback' = 'gemini';
      let modelCalled = false;

      if (ai) {
        modelCalled = true;
        try {
          const responsePromise = ai.models.generateContent({
            model: 'gemini-3.8-flash',
            contents,
            config: {
              systemInstruction,
              temperature: 0.35,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          });
          const resp = await withTimeout(responsePromise, 15000, null);
          if (resp && resp.text) analysisText = resp.text.trim();
        } catch (err: any) {
          console.warn('Gemini deep-analyze failed, falling back:', err.message);
        }
      }

      if (!analysisText) {
        source = 'fallback';
        analysisText = generateFallbackMasterAnalysis(
          preprocessed.cleanedText,
          retrieved,
          req.body?.user_context,
          req.body?.follow_up
        );
        analysisText = `【結合初步資料庫解夢】\n${preliminaryText}\n\n${analysisText}`;
      } else if (!analysisText.includes(preliminaryText.slice(0, 24))) {
        analysisText = `【初步資料庫解夢】\n${preliminaryText}\n\n【深度解夢同分析】\n${analysisText}`;
      }

      analysisText = postProcessAndFilterAnalysis(analysisText, preprocessed.cleanedText);
      if (upgrade && ticket) await markTicketUpgraded(ticket.id);

      console.info('[dream-deep]', {
        user: user.id,
        source,
        model_called: modelCalled,
        stars_deducted: charge.deducted,
        membership_exempt: charge.exempt,
        used_preliminary: Boolean(preliminaryText),
        cost,
      });

      return res.json({
        success: true,
        analysis_text: analysisText,
        report: analysisText,
        deepReport: analysisText,
        cleaned_dream: preprocessed.cleanedText,
        reading_id: ticket?.id || null,
        source,
        model_called: modelCalled,
        stars_deducted: charge.deducted,
        remaining_stars: charge.remaining,
        membership: charge.membership,
        preliminary_used: preliminaryText,
        retrieved_data_used: retrievedData,
        retrieved_counts: {
          symbols: retrieved.symbols.length,
          themes: retrieved.themes.length,
          books_and_rules: retrieved.booksAndRules.length,
        },
        compressed_summary_for_followup: compressSummaryForFollowup(
          analysisText,
          retrieved.symbols.map((s) => s.symbol_name)
        ),
        disclaimer: '本工具提供啟發思考的心理角度解讀，不是絕對答案，最終感受由你自己判斷',
      });
    } catch (err: any) {
      if (charge.deducted > 0) await refundStars(user.id, charge.deducted);
      console.error('Deep analyze error:', err);
      return res.status(500).json({ success: false, error: 'Internal server error' });
    }
  };

  app.post('/api/dream/deep-analyze', rateLimiter, runDeepAnalyze);
  app.post('/api/dream/master-analyze', rateLimiter, runDeepAnalyze);
}

export async function syncAdminStarSet(userId: string, stars: number) {
  return setRemainingStars(userId, stars);
}

export { issueLocalSession };
