import axios from 'axios';

const DEFAULT_API_BASE_URL = 'https://dream-api-gfrb.onrender.com/api';

function resolveApiBaseUrl() {
  try {
    const fromVite = typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_DREAM_API_BASE_URL;
    if (fromVite) return String(fromVite).replace(/\/$/, '');
  } catch {}
  if (typeof window !== 'undefined' && window.__DREAM_API_BASE_URL__) {
    return String(window.__DREAM_API_BASE_URL__).replace(/\/$/, '');
  }
  return DEFAULT_API_BASE_URL;
}

export const API_BASE_URL = resolveApiBaseUrl();

const SUPER_ADMIN_EMAILS = new Set([
  'mysticblaza@gmail.com',
  'leezhixing117@gmail.com',
]);

export function isProtectedSuperAdminEmail(email) {
  return SUPER_ADMIN_EMAILS.has(String(email || '').trim().toLowerCase());
}

function readTokenCandidate(value) {
  const token = String(value || '').trim();
  if (!token || token === 'verified' || token === 'null' || token === 'undefined') return '';
  return token;
}

function readTokenFromAuthBlob(raw) {
  if (!raw) return '';
  try {
    const parsed = JSON.parse(raw);
    return readTokenCandidate(
      parsed?.token ||
        parsed?.access_token ||
        parsed?.accessToken ||
        parsed?.user?.token ||
        parsed?.data?.token
    );
  } catch {
    return '';
  }
}

export function getStoredLoginToken() {
  try {
    const direct = readTokenCandidate(
      localStorage.getItem('token') ||
        localStorage.getItem('access_token') ||
        localStorage.getItem('dream_token') ||
        sessionStorage.getItem('token') ||
        ''
    );
    if (direct) return direct;

    const fromAuth =
      readTokenFromAuthBlob(localStorage.getItem('dream_auth')) ||
      readTokenFromAuthBlob(sessionStorage.getItem('dream_auth'));
    if (fromAuth) {
      localStorage.setItem('token', fromAuth);
      return fromAuth;
    }
    return '';
  } catch {
    return '';
  }
}

function persistLoginToken(data) {
  const token = readTokenCandidate(
    data?.token ||
      data?.access_token ||
      data?.accessToken ||
      data?.data?.token ||
      data?.user?.token
  );
  if (token) {
    localStorage.setItem('token', token);
    try {
      const saved = JSON.parse(localStorage.getItem('dream_auth') || 'null');
      if (saved && typeof saved === 'object') {
        localStorage.setItem('dream_auth', JSON.stringify({ ...saved, token }));
      }
    } catch {}
  }
  return token;
}

function getAuthHeader() {
  const token = getStoredLoginToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function apiError(err, fallback) {
  const status = err?.response?.status ?? err?.status;
  const data = err?.response?.data;
  if (data && typeof data === 'object') {
    return {
      ...data,
      status: status ?? data.status,
      message: data.message || data.error || err?.message || fallback,
    };
  }
  if (err && typeof err === 'object' && typeof err.message === 'string' && err.message.trim()) {
    return { status, message: err.message };
  }
  return { status, message: fallback };
}

function mapAdminUser(raw) {
  const normalized = normalizeUser(raw);
  if (!normalized) return null;
  const stars = Number(normalized.star_coins ?? normalized.stars ?? 0);
  return {
    ...normalized,
    id: String(normalized.id || normalized._id || normalized.email || ''),
    email: normalized.email,
    display_name: normalized.display_name || normalized.displayName,
    displayName: normalized.displayName || normalized.display_name,
    role: normalized.role,
    stars,
    star_coins: stars,
    starCoins: stars,
  };
}

function requireLoginToken(fallback) {
  const token = getStoredLoginToken();
  if (!token) {
    throw { status: 401, message: fallback };
  }
  return token;
}

async function adminApiRequest(method, flaskPath, data, fallback) {
  const token = requireLoginToken(fallback);
  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
  const send = (url) => axios({ method, url, data, headers });

  // Prefer the same-origin proxy on the deployed site so the stored login
  // Bearer token is sent even if a browser blocks the cross-origin Flask call.
  if (typeof window !== 'undefined') {
    try {
      return await send(`/api${flaskPath}`);
    } catch (proxyErr) {
      const proxyStatus = proxyErr?.response?.status;
      const proxyData = proxyErr?.response?.data;
      const proxyLooksMissing =
        !proxyErr?.response ||
        proxyStatus === 404 ||
        (typeof proxyData === 'string' && proxyData.includes('<!doctype html>'));
      if (!proxyLooksMissing) {
        throw proxyErr;
      }
    }
  }

  return await send(`${API_BASE_URL}${flaskPath}`);
}

function proxyLooksMissing(err) {
  const status = err?.response?.status;
  const data = err?.response?.data;
  return (
    !err?.response ||
    status === 404 ||
    (typeof data === 'string' && data.includes('<!doctype html>'))
  );
}

async function flaskAuthRequest(method, flaskPath, data) {
  const headers = {
    'Content-Type': 'application/json',
    ...getAuthHeader(),
  };
  const send = (url) => axios({ method, url, data, headers });

  // Prefer the same-origin proxy so email/password login can store the Flask
  // JWT even when the page origin is blocked by Flask CORS.
  if (typeof window !== 'undefined') {
    try {
      return await send(`/api${flaskPath}`);
    } catch (proxyErr) {
      if (!proxyLooksMissing(proxyErr)) {
        throw proxyErr;
      }
    }
  }

  return await send(`${API_BASE_URL}${flaskPath}`);
}

export async function getAdminUsers() {
  try {
    const res = await adminApiRequest(
      'get',
      '/admin/users',
      undefined,
      '找不到登入憑證。請用電郵及密碼重新登入後再管理會員。'
    );
    const raw = Array.isArray(res.data)
      ? res.data
      : (res.data?.users || res.data?.data || null);
    if (!Array.isArray(raw)) {
      throw { status: res.status, message: '會員名單回應格式不正確，未能載入真實會員。' };
    }
    return raw.map(mapAdminUser).filter(Boolean);
  } catch (err) {
    const parsed = apiError(err, '讀取真實會員名單失敗');
    if (parsed.status === 401) {
      parsed.message = parsed.message || '登入憑證無效或已失效，請用電郵及密碼重新登入後再管理會員。';
    } else if (parsed.status === 403) {
      parsed.message = parsed.message || '只有高級管理員可以讀取真實會員名單。';
    } else if (parsed.status === 404) {
      parsed.message = parsed.message || '未能載入真實會員名單。';
    }
    throw parsed;
  }
}

export async function updateAdminUserRole(userId, role) {
  const path = `/admin/users/${encodeURIComponent(userId)}/role`;
  const payload = { role };
  const fallback = '找不到登入憑證。請用電郵及密碼重新登入後再更改會員等級。';

  try {
    const res = await adminApiRequest('patch', path, payload, fallback);
    return res.data;
  } catch (err) {
    const status = err?.response?.status || err?.status;
    if (status === 404 || status === 405) {
      try {
        const res = await adminApiRequest('put', path, payload, fallback);
        return res.data;
      } catch (putErr) {
        throw apiError(putErr, '更改會員等級失敗，伺服器未儲存變更。');
      }
    }
    throw apiError(err, '更改會員等級失敗，伺服器未儲存變更。');
  }
}

export async function deleteAdminUser(userId) {
  try {
    const res = await adminApiRequest(
      'delete',
      `/admin/users/${encodeURIComponent(userId)}`,
      undefined,
      '找不到登入憑證。請用電郵及密碼重新登入後再刪除會員。'
    );
    return res.data;
  } catch (err) {
    throw apiError(err, '刪除會員失敗，伺服器未刪除該帳號。');
  }
}

export function extractAnalysisText(data) {
  if (!data) return '';
  if (typeof data === 'string') return data;
  if (typeof data.report === 'string' && data.report.trim()) return data.report;
  if (typeof data.deepReport === 'string' && data.deepReport.trim()) return data.deepReport;
  if (typeof data.analysis === 'string' && data.analysis.trim()) return data.analysis;
  if (typeof data.analysisResult === 'string' && data.analysisResult.trim()) return data.analysisResult;
  const choice = data.choices?.[0]?.message?.content || data.choices?.[0]?.text;
  if (typeof choice === 'string' && choice.trim()) return choice;
  if (typeof data.content === 'string' && data.content.trim()) return data.content;
  return '';
}

function readDisplayNameMap() {
  try {
    return JSON.parse(localStorage.getItem('dreamwisdom_display_names') || '{}') || {};
  } catch {
    return {};
  }
}

export function rememberDisplayName(email, displayName) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(displayName || '').trim();
  if (!cleanEmail || !cleanName) return;
  const map = readDisplayNameMap();
  map[cleanEmail] = cleanName;
  localStorage.setItem('dreamwisdom_display_names', JSON.stringify(map));
}

export function lookupDisplayName(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  return readDisplayNameMap()[cleanEmail] || '';
}

export function normalizeUser(raw, extras = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const email = String(raw.email || extras.email || '').trim().toLowerCase();
  const id = String(raw._id || raw.id || extras.id || email || '');
  const stars = raw.star_coins ?? raw.starCoins ?? raw.stars ?? extras.star_coins ?? extras.stars ?? 0;
  let role = raw.role || extras.role || 'free';
  if (SUPER_ADMIN_EMAILS.has(email)) role = 'super_admin';
  return {
    ...raw,
    _id: raw._id || id,
    id,
    email,
    display_name: raw.display_name || raw.displayName || extras.display_name || lookupDisplayName(email) || (email ? email.split('@')[0] : 'Dreamer'),
    displayName: raw.displayName || raw.display_name || extras.display_name || lookupDisplayName(email) || (email ? email.split('@')[0] : 'Dreamer'),
    role,
    stars,
    star_coins: stars,
    starCoins: stars,
    email_verified: raw.email_verified !== false,
    created_at: raw.created_at || raw.createdAt || extras.created_at,
  };
}

export function normalizeDreamRecord(record) {
  if (!record || typeof record !== 'object') return null;
  const dreamContent = record.dreamContent || record.dream_content || record.dream_text || '';
  const analysis = record.analysis || record.analysisResult || record.basicReport || record.report || '';
  const createdAt = record.createdAt || record.created_at || record.createAt || new Date().toISOString();
  return {
    ...record,
    _id: String(record._id || record.id || ''),
    id: String(record._id || record.id || ''),
    dreamContent,
    analysis,
    tags: Array.isArray(record.tags) ? record.tags : [],
    createdAt,
  };
}

export function dreamRecordToEntry(record) {
  const normalized = normalizeDreamRecord(record);
  if (!normalized) return null;
  const text = normalized.dreamContent || '';
  const analysis = normalized.analysis || '';
  return {
    id: normalized.id,
    title: text ? `${text.slice(0, 16)}${text.length > 16 ? '…' : ''}` : '夢境紀錄',
    dream_text: text,
    created_at: typeof normalized.createdAt === 'string' ? normalized.createdAt : new Date(normalized.createdAt).toISOString(),
    tags: normalized.tags,
    report_json: {
      title: '夢境解讀報告',
      summary: analysis.slice(0, 160),
      symbols: [],
      perspectives: analysis ? [{ name: '解夢報告', text: analysis }] : [],
      questions: [],
      sources: [],
    },
  };
}

function analysisAuthHeaders() {
  return {
    'Content-Type': 'application/json',
    ...getAuthHeader(),
  };
}

export async function getDreamAnalysis(payload) {
  try {
    const body = { ...(payload || {}) };
    if (!body.dreamContent) {
      body.dreamContent = body.dream_content || body.dream || body.dreamText || body.user_dream || '';
    }
    const res = await axios.post('/api/dream/basic-analyze', {
      user_dream: body.dreamContent,
      dreamContent: body.dreamContent,
      user_context: body.user_context,
    }, { headers: analysisAuthHeaders() });
    const report = extractAnalysisText(res.data) || res.data?.analysis_text || '';
    return { ...(res.data || {}), report, deepReport: report };
  } catch (err) {
    throw apiError(err, '基本解夢失敗');
  }
}

export async function getDeepDreamAnalysis(payload) {
  try {
    const body = { ...(payload || {}) };
    if (!body.dreamContent) {
      body.dreamContent = body.dream_content || body.dream || body.dreamText || body.user_dream || '';
    }
    if (!body.dreamContent && (body.answers || body.quizAnswers)) {
      const answers = body.answers || body.quizAnswers || {};
      body.dreamContent = [
        body.dreamContent,
        answers.q1 && `問題1：${answers.q1}`,
        answers.q2 && `問題2：${answers.q2}`,
        answers.q3 && `問題3：${answers.q3}`,
      ].filter(Boolean).join('\n');
    }
    const res = await axios.post('/api/dream/deep-analyze', {
      user_dream: body.dreamContent,
      dreamContent: body.dreamContent,
      reading_id: body.reading_id || body.preliminary_reading_id,
      preliminary_interpretation: body.preliminary_interpretation || body.simple_analysis || body.basicReport,
      quizAnswers: body.quizAnswers || body.answers,
      user_context: body.user_context,
    }, { headers: analysisAuthHeaders() });
    const report = extractAnalysisText(res.data) || res.data?.analysis_text || '';
    return { ...(res.data || {}), report, deepReport: report };
  } catch (err) {
    throw apiError(err, '深度解夢失敗');
  }
}

export async function saveDreamRecord(data) {
  try {
    const payload = {
      dreamContent: data?.dreamContent || data?.dream_content || data?.dream_text || '',
      analysis: data?.analysis || data?.basicReport || data?.analysisResult || data?.report || data?.deepReport || '',
      tags: data?.tags || [],
    };
    const res = await axios.post(`${API_BASE_URL}/dream-record`, payload, {
      headers: getAuthHeader(),
    });
    return res.data;
  } catch (err) {
    throw apiError(err, '儲存夢境失敗');
  }
}

export async function getDreamHistory() {
  try {
    const res = await axios.get(`${API_BASE_URL}/dream-records`, {
      headers: getAuthHeader(),
    });
    const raw = Array.isArray(res.data) ? res.data : (res.data?.records || res.data?.dreams || []);
    const records = raw.map(normalizeDreamRecord).filter(Boolean);
    return records;
  } catch (err) {
    throw apiError(err, '讀取夢境紀錄失敗');
  }
}

export async function deleteDreamRecord(recordId) {
  try {
    const res = await axios.delete(`${API_BASE_URL}/dream-record/${recordId}`, {
      headers: getAuthHeader(),
    });
    return res.data;
  } catch (err) {
    throw apiError(err, '刪除夢境失敗');
  }
}

export async function updateDreamRecord(recordId, data) {
  try {
    const payload = {
      dreamContent: data?.dreamContent || data?.dream_content || data?.dream_text,
      analysis: data?.analysis || data?.basicReport || data?.analysisResult || data?.report,
      tags: data?.tags || [],
    };
    const res = await axios.put(`${API_BASE_URL}/dream-record/${recordId}`, payload, {
      headers: getAuthHeader(),
    });
    return res.data;
  } catch (err) {
    throw apiError(err, '更新夢境失敗');
  }
}

export async function sendRegisterCode(payload) {
  try {
    const res = await axios.post(`${API_BASE_URL}/send-register-code`, payload);
    return res.data;
  } catch (err) {
    throw apiError(err, '發送註冊驗證碼失敗');
  }
}

export async function verifyRegister(payload) {
  try {
    const res = await axios.post(`${API_BASE_URL}/verify-register`, payload);
    const data = res.data || {};
    persistLoginToken(data);
    if (data.user) {
      data.user = normalizeUser(data.user, payload);
    }
    return data;
  } catch (err) {
    throw apiError(err, '驗證註冊失敗');
  }
}

export async function loginUser(payload) {
  try {
    const res = await flaskAuthRequest('post', '/login', payload);
    const data = res.data || {};
    persistLoginToken(data);
    let user = data.user ? normalizeUser(data.user, data) : null;
    if (!user && getStoredLoginToken()) {
      try {
        const me = await getMe();
        user = me.user;
      } catch {
        user = normalizeUser({ email: data.email, star_coins: data.star_coins }, data);
      }
    } else if (!user) {
      user = normalizeUser({ email: data.email, star_coins: data.star_coins }, data);
    }
    return { ...data, user };
  } catch (err) {
    throw apiError(err, '登入失敗');
  }
}

export async function getMe() {
  try {
    const res = await flaskAuthRequest('get', '/me');
    const data = res.data || {};
    const user = normalizeUser(data.user || data);
    return { ...data, user };
  } catch (err) {
    throw apiError(err, '獲取用戶資訊失敗');
  }
}

export async function sendResetCode(payload) {
  try {
    const res = await axios.post(`${API_BASE_URL}/send-reset-code`, payload);
    return res.data;
  } catch (err) {
    throw apiError(err, '發送重設密碼驗證碼失敗');
  }
}

export async function resetPassword(payload) {
  try {
    const res = await axios.post(`${API_BASE_URL}/reset-password`, {
      email: payload?.email,
      code: payload?.code,
      newPassword: payload?.newPassword || payload?.password,
    });
    return res.data;
  } catch (err) {
    throw apiError(err, '重設密碼失敗');
  }
}

export const verifyResetPassword = resetPassword;
export const forgotPassword = sendResetCode;

export async function submitDreamAnalysis(payload) {
  return getDreamAnalysis(payload);
}
export async function submitDreamSave(data) {
  return saveDreamRecord(data);
}
export async function submitDreamList() {
  return getDreamHistory();
}
export async function submitDreamDel(id) {
  return deleteDreamRecord(id);
}
export async function submitDreamEdit(id, data) {
  return updateDreamRecord(id, data);
}
export async function submitUserInfo() {
  return getMe();
}
export async function submitLogout() {
  localStorage.removeItem('token');
  localStorage.removeItem('dream_auth');
  return true;
}

export const submitDreamQuiz = getDeepDreamAnalysis;
export const deepDreamAnalyze = getDeepDreamAnalysis;
export async function startAdWatch(adId) {
  try {
    const res = await axios.post('/api/dream/ad-watch/start', { ad_id: adId }, { headers: analysisAuthHeaders() });
    return res.data;
  } catch (err) {
    throw apiError(err, '未能開始廣告觀看時段');
  }
}

export async function completeAdWatch(sessionId) {
  try {
    const res = await axios.post('/api/dream/ad-watch/complete', { session_id: sessionId }, { headers: analysisAuthHeaders() });
    return res.data;
  } catch (err) {
    throw apiError(err, '未能領取廣告星星幣');
  }
}

export async function watchAdGetStars() {
  throw {
    status: 410,
    message: '未開始廣告觀看時段，不能增加星星幣。',
  };
}

export async function getMembershipStatus() {
  const res = await axios.get('/api/membership/status', { headers: analysisAuthHeaders() });
  return res.data;
}

export async function activateMembershipPlan(plan) {
  const res = await axios.post('/api/membership/activate', { plan }, { headers: analysisAuthHeaders() });
  return res.data;
}

export async function createMembershipCheckout(plan) {
  try {
    const res = await axios.post('/api/membership/checkout', { plan }, { headers: analysisAuthHeaders() });
    return res.data;
  } catch (err) {
    throw apiError(err, '未能開始 Stripe 付款');
  }
}

export async function confirmMembershipCheckout(sessionId) {
  try {
    const res = await axios.post(
      '/api/membership/checkout/confirm',
      { session_id: sessionId },
      { headers: analysisAuthHeaders() }
    );
    return res.data;
  } catch (err) {
    throw apiError(err, '未能確認付款');
  }
}
