import React, { createContext, useContext, useState, useEffect } from 'react';
import { getMe, normalizeUser } from './services/dreamApi';

const AuthContext = createContext();

function readStoredAuth() {
  try {
    const saved = localStorage.getItem('dream_auth');
    if (saved) return normalizeUser(JSON.parse(saved));
  } catch {}
  return null;
}

export function AuthProvider({ children }) {
  const [authData, setAuthData] = useState(() => readStoredAuth());

  const login = (userInfo) => {
    const normalized = normalizeUser(userInfo);
    setAuthData(normalized);
    if (normalized) {
      localStorage.setItem('dream_auth', JSON.stringify(normalized));
    }
  };

  const logout = () => {
    setAuthData(null);
    localStorage.removeItem('dream_auth');
    localStorage.removeItem('token');
  };

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return;
    getMe()
      .then((res) => {
        if (res?.user) login(res.user);
      })
      .catch(() => {});
  }, []);

  const userId = authData?._id || authData?.id || null;
  const email = authData?.email || null;
  const starCoins = authData?.star_coins ?? authData?.starCoins ?? authData?.stars ?? 0;
  const isLogin = !!authData || !!localStorage.getItem('token');

  return (
    <AuthContext.Provider value={{
      userId,
      email,
      starCoins,
      isLogin,
      user: authData,
      login,
      logout
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
