import { useEffect, useState } from 'react';

/**
 * Rewarded-ad gate for joining a contest.
 *
 * In production, replace the simulated countdown with a real Google IMA SDK
 * (or AdSense rewarded) call. On the SDK's `complete` event, call onComplete().
 *
 * Until then, this gives users a realistic feel: a 6-second countdown, then a
 * "Continue" button enables. The backend ad-view token is only issued AFTER
 * the parent component calls contestApi.issueAdToken() — keeping the flow
 * exactly matching the production wiring.
 */
const COUNTDOWN_SECS = 6;

export default function RewardedAdModal({ open, onComplete, onCancel, contestName }) {
  const [secs, setSecs] = useState(COUNTDOWN_SECS);

  useEffect(() => {
    if (!open) { setSecs(COUNTDOWN_SECS); return; }
    if (secs <= 0) return;
    const t = setTimeout(() => setSecs((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [open, secs]);

  if (!open) return null;

  return (
    <div className="modal-backdrop">
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
        <span className="eyebrow">Sponsored</span>
        <h3 style={{ marginTop: 8 }}>Watch a short ad to enter</h3>
        <p style={{ color: 'var(--text-2)', marginTop: 6, marginBottom: 20 }}>
          You're joining <strong style={{ color: 'var(--text-0)' }}>{contestName}</strong>.
          Entry is free — but please support us by watching this ad.
        </p>

        <div
          style={{
            height: 220,
            borderRadius: 12,
            background:
              'repeating-linear-gradient(45deg, var(--ink-3), var(--ink-3) 10px, var(--ink-2) 10px, var(--ink-2) 20px)',
            border: '1px solid var(--line-2)',
            display: 'grid',
            placeItems: 'center',
            color: 'var(--text-3)',
            fontSize: '0.85rem',
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            marginBottom: 20,
          }}
        >
          [ ad creative renders here ]
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" onClick={onCancel}>Cancel</button>
          <button
            className="btn btn-primary"
            disabled={secs > 0}
            onClick={onComplete}
          >
            {secs > 0 ? `Continue in ${secs}s` : 'Continue'}
          </button>
        </div>
      </div>
    </div>
  );
}
