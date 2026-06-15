export const fmtDateTime = (iso) => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  } catch { return iso; }
};

export const fmtOvers = (legalBalls) => {
  if (!legalBalls && legalBalls !== 0) return '0.0';
  const overs = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return `${overs}.${balls}`;
};

export const fmtStrikeRate = (runs, balls) => {
  if (!balls) return '0.00';
  return ((runs * 100) / balls).toFixed(2);
};

export const fmtEconomy = (runs, balls) => {
  if (!balls) return '0.00';
  const overs = balls / 6;
  return (runs / overs).toFixed(2);
};

/** Sum legal balls across all overs in an innings. */
export const inningsLegalBalls = (innings) => {
  if (!innings?.overs) return 0;
  return innings.overs.reduce((sum, o) => sum + (o.legalBalls || 0), 0);
};

/** ISO -> input[type=datetime-local] value */
export const toLocalInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
