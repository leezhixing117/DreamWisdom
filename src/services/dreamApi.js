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

function getAuthHeader() {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function apiError(err, fallback) {
  const data = err?.response?.data;
  if (data && typeof data === 'object') {
    return {
      ...data,
      message: data.message || data.error || fallback,
    };
  }
  return { message: fallback };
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

export async function getDreamAnalysis(payload) {
  try {
    const body = { ...(payload || {}) };
    if (!body.dreamContent) {
      body.dreamContent = body.dream_content || body.dream || body.dreamText || '';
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
    const res = await axios.post(`${API_BASE_URL}/analyze`, body);
    const report = extractAnalysisText(res.data);
    return { ...(res.data || {}), report, deepReport: report };
  } catch (err) {
    throw apiError(err, '解夢API請求失敗');
  }
}
export const getDeepDreamAnalysis = getDreamAnalysis;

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
    if (data.token) {
      localStorage.setItem('token', data.token);
    }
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
    const res = await axios.post(`${API_BASE_URL}/login`, payload);
    const data = res.data || {};
    if (data.token) {
      localStorage.setItem('token', data.token);
    }
    let user = data.user ? normalizeUser(data.user, data) : null;
    if (!user && data.token) {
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
    const res = await axios.get(`${API_BASE_URL}/me`, {
      headers: getAuthHeader(),
    });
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

export const submitDreamQuiz = getDreamAnalysis;
export const deepDreamAnalyze = getDreamAnalysis;
export async function watchAdGetStars() {
  return { ok: true };
}
