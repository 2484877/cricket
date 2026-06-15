export function Spinner() {
  return <div className="spinner" aria-label="loading" />;
}

export function Empty({ icon = '🏏', title, hint }) {
  return (
    <div className="empty">
      <div className="icon">{icon}</div>
      <h3 style={{ color: 'var(--text-1)', marginBottom: 6 }}>{title}</h3>
      {hint && <p>{hint}</p>}
    </div>
  );
}

export function Modal({ open, onClose, children }) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export function StatusBadge({ status }) {
  const s = (status || '').toLowerCase();
  if (s === 'live') {
    return <span className="badge live"><span className="live-dot" /> Live</span>;
  }
  if (s === 'completed') return <span className="badge completed">Completed</span>;
  if (s === 'cancelled') return <span className="badge completed">Cancelled</span>;
  return <span className="badge upcoming">Upcoming</span>;
}
