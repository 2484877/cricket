import { createContext, useContext, useState, useCallback } from 'react';
import { authApi } from '../api/endpoints';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(() => {
    const raw = localStorage.getItem('sc_admin');
    return raw ? JSON.parse(raw) : null;
  });

  const login = useCallback(async (body) => {
    const r = await authApi.login(body);
    localStorage.setItem('sc_token', r.token);
    const u = { id: r.adminId, username: r.username };
    localStorage.setItem('sc_admin', JSON.stringify(u));
    setAdmin(u);
    return r;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('sc_token');
    localStorage.removeItem('sc_admin');
    setAdmin(null);
  }, []);

  return (
    <AuthCtx.Provider value={{ admin, login, logout }}>{children}</AuthCtx.Provider>
  );
}

export const useAuth = () => {
  const c = useContext(AuthCtx);
  if (!c) throw new Error('useAuth must be inside AuthProvider');
  return c;
};
