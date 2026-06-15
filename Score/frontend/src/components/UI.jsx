export function Spinner() {
  return <div className="spinner" />;
}

export function Empty({ title, hint }) {
  return (
    <div className="empty">
      <h3 style={{ color: 'var(--text-1)', marginBottom: 6 }}>{title}</h3>
      {hint && <p>{hint}</p>}
    </div>
  );
}

export function Modal({ open, onClose, children }) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}

export function PhaseBadge({ status }) {
  const s = (status || '').toLowerCase();
  if (s === 'live') return <span className="badge live"><span className="live-dot" /> Live</span>;
  return <span className={`badge ${s}`}>{s}</span>;
}
