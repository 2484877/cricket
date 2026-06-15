import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { authApi, userApi } from '../api/endpoints';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem('fc_user');
    return raw ? JSON.parse(raw) : null;
  });
  const [hydrating, setHydrating] = useState(false);

  // On page reload, if we have a token, fetch fresh /users/me so wallet etc. is current.
  useEffect(() => {
    const token = localStorage.getItem('fc_token');
    if (!token || !user) return;
    setHydrating(true);
    userApi.me()
      .then((u) => {
        const merged = { ...user, ...u };
        setUser(merged);
        localStorage.setItem('fc_user', JSON.stringify(merged));
      })
      .catch(() => {/* interceptor handles 401 */})
      .finally(() => setHydrating(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persist = (token, u) => {
    localStorage.setItem('fc_token', token);
    localStorage.setItem('fc_user', JSON.stringify(u));
    setUser(u);
  };

  const signup = async (body) => {
    const r = await authApi.signup(body);
    persist(r.token, { id: r.userId, username: r.username, email: r.email, roles: r.roles });
    return r;
  };

  const login = async (body) => {
    const r = await authApi.login(body);
    persist(r.token, { id: r.userId, username: r.username, email: r.email, roles: r.roles });
    return r;
  };

  const logout = useCallback(async () => {
    try { await authApi.logout(); } catch {}
    localStorage.removeItem('fc_token');
    localStorage.removeItem('fc_user');
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const u = await userApi.me();
      setUser((prev) => {
        const next = { ...prev, ...u };
        localStorage.setItem('fc_user', JSON.stringify(next));
        return next;
      });
      return u;
    } catch { return null; }
  }, []);

  const isAdmin = !!user?.roles?.includes('ADMIN');

  return (
    <AuthCtx.Provider value={{ user, isAdmin, signup, login, logout, refreshUser, hydrating }}>
      {children}
    </AuthCtx.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
};
