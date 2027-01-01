import React, { useState, useEffect } from 'react';
import {
  loginUser,
  sendRegisterCode,
  verifyRegister,
  sendResetCode,
  resetPassword,
  normalizeUser,
  rememberDisplayName,
} from '../services/dreamApi';

type User = {
  id: string;
  _id?: string;
  email: string;
  display_name?: string;
  displayName?: string;
  role: 'admin' | 'user' | 'free' | 'paid' | 'super_admin';
  stars?: number;
};

type BannedRecord = {
  email: string;
};

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLogin: (user: User) => void;
  bannedRecords?: BannedRecord[];
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  onLogin,
  bannedRecords = [],
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'verifyCode' | 'forgot' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [code, setCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setMode('login');
      setEmail('');
      setPassword('');
      setNewPassword('');
      setCode('');
      setDisplayName('');
      setErrMsg(null);
      setSuccessMsg(null);
    }
  }, [isOpen]);

  const isBanned = (targetEmail: string) => {
    return bannedRecords.some(b => b.email.toLowerCase() === targetEmail.toLowerCase());
  };

  const finishLogin = (user: any) => {
    const normalized = normalizeUser(user);
    if (!normalized) {
      throw { message: '登入成功，但未能讀取用戶資料' };
    }
    const emailPrefix = (normalized.email || '').split('@')[0];
    if (normalized.display_name && normalized.display_name !== emailPrefix) {
      rememberDisplayName(normalized.email, normalized.display_name);
    }
    const storedToken = localStorage.getItem('token') || user?.token || '';
    localStorage.setItem(
      'dream_auth',
      JSON.stringify(storedToken ? { ...normalized, token: storedToken } : normalized)
    );
    if (storedToken) {
      localStorage.setItem('token', storedToken);
    }
    onLogin(normalized as User);
    onClose();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    setSuccessMsg(null);
    const trimEmail = email.trim().toLowerCase();
    if (isBanned(trimEmail)) {
      setErrMsg('此電郵已被限制使用');
      return;
    }
    setBusy(true);
    try {
      const res = await loginUser({ email: trimEmail, password });
      let display = res.user?.display_name || res.user?.displayName;
      try {
        const saved = JSON.parse(localStorage.getItem('dream_auth') || 'null');
        if (saved?.email === trimEmail) display = saved.display_name || saved.displayName || display;
      } catch {}
      finishLogin({
        ...(res.user || { email: trimEmail, star_coins: res.star_coins }),
        token: res.token,
        display_name: display,
        displayName: display,
      });
    } catch (err: any) {
      setErrMsg(err.message || '電郵或密碼錯誤');
    } finally {
      setBusy(false);
    }
  };

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    setSuccessMsg(null);
    const trimEmail = email.trim().toLowerCase();
    if (isBanned(trimEmail)) {
      setErrMsg('此電郵已被限制使用');
      return;
    }
    if (!displayName.trim()) {
      setErrMsg('請輸入顯示名稱');
      return;
    }
    if (password.length < 6) {
      setErrMsg('密碼最少6位');
      return;
    }
    setBusy(true);
    try {
      await sendRegisterCode({ email: trimEmail, displayName: displayName.trim(), password });
      setSuccessMsg('驗證碼已發送到你的電郵，請查收');
      setMode('verifyCode');
    } catch (err: any) {
      setErrMsg(err.message || '發送驗證碼失敗');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const trimEmail = email.trim().toLowerCase();
      const res = await verifyRegister({
        email: trimEmail,
        code,
        displayName: displayName.trim(),
        password
      });
      if (res.token && res.user) {
        finishLogin({ ...res.user, token: res.token });
        return;
      }
      const loginRes = await loginUser({ email: trimEmail, password });
      finishLogin({
        ...(loginRes.user || {}),
        token: loginRes.token,
        email: trimEmail,
        display_name: displayName.trim(),
        displayName: displayName.trim(),
      });
    } catch (err: any) {
      setErrMsg(err.message || '驗證碼錯誤或已過期');
    } finally {
      setBusy(false);
    }
  };

  const handleSendReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    setSuccessMsg(null);
    const trimEmail = email.trim().toLowerCase();
    if (!trimEmail) {
      setErrMsg('請輸入電郵');
      return;
    }
    setBusy(true);
    try {
      await sendResetCode({ email: trimEmail });
      setSuccessMsg('重設密碼驗證碼已發送到你的電郵');
      setMode('reset');
    } catch (err: any) {
      setErrMsg(err.message || '發送重設密碼驗證碼失敗');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    setSuccessMsg(null);
    if (newPassword.length < 6) {
      setErrMsg('密碼最少6位');
      return;
    }
    setBusy(true);
    try {
      await resetPassword({
        email: email.trim().toLowerCase(),
        code: code.trim(),
        newPassword,
      });
      setSuccessMsg('密碼已重設，請用新密碼登入');
      setPassword('');
      setMode('login');
    } catch (err: any) {
      setErrMsg(err.message || '重設密碼失敗');
    } finally {
      setBusy(false);
    }
  };

  if (!isOpen) return null;

  const title =
    mode === 'login' ? '帳號登入'
    : mode === 'register' ? '新用戶註冊'
    : mode === 'verifyCode' ? '輸入驗證碼'
    : mode === 'forgot' ? '忘記密碼'
    : '重設密碼';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0C4A6E]/45 backdrop-blur-sm">
      <div className="dream-glass-card p-6 w-full max-w-md text-[#12344D]">
        <h2 className="text-xl font-bold mb-4 text-[#0B3A5B]">{title}</h2>
        <p style={{color:'#1E4A6D',fontSize:'14px',marginBottom:'18px'}}>
          💡 溫馨通知：現階段支援電郵註冊登入
        </p>

        {errMsg && <p className="text-red-500 mb-3">{errMsg}</p>}
        {successMsg && <p className="text-emerald-500 mb-3">{successMsg}</p>}

        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-3">
            <input
              className="w-full border p-2 rounded dark:bg-slate-700 dark:text-white"
              type="email"
              placeholder="電郵 Email"
              value={email}
              onChange={e=>setEmail(e.target.value)}
              required
            />
            <input
              className="w-full border p-2 rounded dark:bg-slate-700 dark:text-white"
              type="password"
              placeholder="密碼"
              value={password}
              onChange={e=>setPassword(e.target.value)}
              required
            />
            <button
              type="submit"
              disabled={busy}
              className="keep-light-text w-full bg-blue-600 text-white py-2 rounded disabled:opacity-60"
            >
              {busy ? '處理中...' : '登入'}
            </button>
            <button
              type="button"
              onClick={()=>setMode('forgot')}
              className="w-full text-blue-600 py-1"
            >
              忘記密碼？
            </button>
            <button
              type="button"
              onClick={()=>setMode('register')}
              className="w-full text-blue-600 py-1"
            >
              未有帳號？按此註冊
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full border py-2 rounded mt-1"
            >
              關閉
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleSendCode} className="space-y-3">
            <input
              className="w-full border p-2 rounded dark:bg-slate-700 dark:text-white"
              type="text"
              placeholder="顯示名稱"
              value={displayName}
              onChange={e=>setDisplayName(e.target.value)}
              required
            />
            <input
              className="w-full border p-2 rounded dark:bg-slate-700 dark:text-white"
              type="email"
              placeholder="電郵 Email"
              value={email}
              onChange={e=>setEmail(e.target.value)}
              required
            />
            <input
              className="w-full border p-2 rounded dark:bg-slate-700 dark:text-white"
              type="password"
              placeholder="設定密碼"
              value={password}
              onChange={e=>setPassword(e.target.value)}
              required
            />
            <button
              type="submit"
              disabled={busy}
              className="keep-light-text w-full bg-blue-600 text-white py-2 rounded disabled:opacity-60"
            >
              {busy ? '發送中...' : '發送電郵驗證碼'}
            </button>
            <button
              type="button"
              onClick={()=>setMode('login')}
              className="w-full text-blue-600 py-1"
            >
              已有帳號？去登入
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full border py-2 rounded mt-1"
            >
              關閉
            </button>
          </form>
        )}

        {mode === 'verifyCode' && (
          <form onSubmit={handleVerifyRegister} className="space-y-3">
            <input
              className="w-full border p-2 rounded dark:bg-slate-700 dark:text-white"
              type="text"
              placeholder="輸入6位數驗證碼"
              value={code}
              onChange={e=>setCode(e.target.value)}
              required
            />
            <button
              type="submit"
              disabled={busy}
              className="keep-light-text w-full bg-blue-600 text-white py-2 rounded disabled:opacity-60"
            >
              {busy ? '驗證中...' : '確認註冊'}
            </button>
            <button
              type="button"
              onClick={()=>setMode('register')}
              className="w-full text-blue-600 py-1"
            >
              重新發送驗證碼
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-full border py-2 rounded mt-1"
            >
              關閉
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleSendReset} className="space-y-3">
            <input
              className="w-full border p-2 rounded dark:bg-slate-700 dark:text-white"
              type="email"
              placeholder="註冊電郵 Email"
              value={email}
              onChange={e=>setEmail(e.target.value)}
              required
            />
            <button
              type="submit"
              disabled={busy}
              className="keep-light-text w-full bg-blue-600 text-white py-2 rounded disabled:opacity-60"
            >
              {busy ? '發送中...' : '發送重設驗證碼'}
            </button>
            <button
              type="button"
              onClick={()=>setMode('login')}
              className="w-full text-blue-600 py-1"
            >
              返回登入
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleResetPassword} className="space-y-3">
            <input
              className="w-full border p-2 rounded dark:bg-slate-700 dark:text-white"
              type="text"
              placeholder="輸入6位數驗證碼"
              value={code}
              onChange={e=>setCode(e.target.value)}
              required
            />
            <input
              className="w-full border p-2 rounded dark:bg-slate-700 dark:text-white"
              type="password"
              placeholder="新密碼（最少6位）"
              value={newPassword}
              onChange={e=>setNewPassword(e.target.value)}
              required
            />
            <button
              type="submit"
              disabled={busy}
              className="keep-light-text w-full bg-blue-600 text-white py-2 rounded disabled:opacity-60"
            >
              {busy ? '處理中...' : '確認重設密碼'}
            </button>
            <button
              type="button"
              onClick={()=>setMode('forgot')}
              className="w-full text-blue-600 py-1"
            >
              重新發送驗證碼
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
