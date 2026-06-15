import { createContext, useContext, useState, useCallback } from 'react';

const ToastCtx = createContext(null);
let id = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((message, kind = 'info', ttl = 3000) => {
    const n = id++;
    setToasts((t) => [...t, { id: n, message, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== n)), ttl);
  }, []);
  return (
    <ToastCtx.Provider value={{
      info:    (m) => push(m, 'info'),
      success: (m) => push(m, 'success'),
      error:   (m) => push(m, 'error'),
    }}>
      {children}
      <div className="toast-stack" role="status">
        {toasts.map((t) => <div key={t.id} className={`toast ${t.kind}`}>{t.message}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);
