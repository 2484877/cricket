export const fmtINR = (n) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// "Runs" are the in-app virtual currency (game coin equivalent).
// Display as "R 500" — parallels "₹500" visually, reads cleanly, and
// stays on-theme for a cricket app.
export const fmtCoins = (n) => `R ${Number(n || 0).toLocaleString('en-IN')}`;

export const fmtDateTime = (iso) => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
    });
  } catch { return iso; }
};

export const fmtRelative = (iso) => {
  if (!iso) return '';
  const ms = new Date(iso) - new Date();
  const abs = Math.abs(ms);
  const mins = Math.round(ms / 60000);
  const hrs  = Math.round(ms / 3_600_000);
  const days = Math.round(ms / 86_400_000);
  if (abs < 60_000) return 'just now';
  if (abs < 3_600_000) return mins > 0 ? `in ${mins}m` : `${-mins}m ago`;
  if (abs < 86_400_000) return hrs > 0 ? `in ${hrs}h` : `${-hrs}h ago`;
  return days > 0 ? `in ${days}d` : `${-days}d ago`;
};