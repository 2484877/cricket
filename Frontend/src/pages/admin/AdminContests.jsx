import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Spinner, Modal } from '../../components/UI';
import { adminApi, contestApi, matchApi } from '../../api/endpoints';
import { useToast } from '../../context/ToastContext';

/**
 * Admin contest manager. Shows contests for one match at a time.
 *
 *   - Create a new contest (defaults to 1000-slot template)
 *   - Live-preview the prize breakup for the current size
 *   - Post announcements visible to all users on the contest detail page
 *   - Manually trigger prize distribution (normally automatic on COMPLETED)
 *
 * The match selector reads `?matchId=...` from the URL so other pages can
 * deep-link here (e.g. "Manage contests" button on AdminMatches).
 */
export default function AdminContests() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [matches, setMatches] = useState([]);
  const [matchId, setMatchId] = useState(params.get('matchId') || '');
  const [contests, setContests] = useState(null);

  // Modals
  const [createOpen, setCreateOpen] = useState(false);
  const [announceFor, setAnnounceFor] = useState(null);   // contest id
  const [previewSize, setPreviewSize] = useState(null);   // contest id

  // Create form
  const [form, setForm] = useState({ name: '', description: '', initialSize: 1000 });

  useEffect(() => {
    matchApi.list().then((m) => {
      setMatches(m);
      if (!matchId && m.length) setMatchId(m[0].id);
    }).catch(() => setMatches([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (matchId) setParams({ matchId });
    if (!matchId) return;
    setContests(null);
    contestApi.listForMatch(matchId).then(setContests).catch(() => setContests([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  const create = async () => {
    if (!form.name.trim()) return toast.error('Contest name is required');
    try {
      await adminApi.createContest({ ...form, matchId, initialSize: form.initialSize || 1000 });
      toast.success('Contest created');
      setCreateOpen(false);
      setForm({ name: '', description: '', initialSize: 1000 });
      contestApi.listForMatch(matchId).then(setContests);
    } catch (e) { toast.error(e.message); }
  };

  const distribute = async (c) => {
    if (!confirm(`Distribute prizes for "${c.name}" now? This is normally automatic.`)) return;
    try {
      await adminApi.distribute(c.id);
      toast.success('Prizes distributed');
      contestApi.listForMatch(matchId).then(setContests);
    } catch (e) { toast.error(e.message); }
  };

  const selectedMatch = useMemo(() => matches.find((m) => m.id === matchId), [matches, matchId]);

  return (
    <>
      <div className="page-header">
        <div>
          <h1>Contests</h1>
          {selectedMatch && (
            <p style={{ color: 'var(--text-2)', marginTop: 4 }}>
              {selectedMatch.name} · {selectedMatch.status}
            </p>
          )}
        </div>
        <button className="btn btn-primary" onClick={() => setCreateOpen(true)}
                disabled={!matchId || selectedMatch?.status === 'COMPLETED'}>
          + New contest
        </button>
      </div>

      <div className="card" style={{ marginBottom: 14 }}>
        <label>Match</label>
        <select value={matchId} onChange={(e) => setMatchId(e.target.value)} style={{ maxWidth: 480 }}>
          <option value="">— pick a match —</option>
          {matches.map((m) => (
            <option key={m.id} value={m.id}>{m.name} — {m.status}</option>
          ))}
        </select>
      </div>

      {!matchId && (
        <div className="card empty">
          <p>Pick a match above to manage its contests.</p>
        </div>
      )}

      {matchId && !contests && <Spinner />}
      {matchId && contests && contests.length === 0 && (
        <div className="card empty">
          <h3>No contests yet</h3>
          <p style={{ color: 'var(--text-2)', marginTop: 6 }}>
            Create the first contest — users will see it on the match page.
          </p>
        </div>
      )}

      {contests && contests.length > 0 && (
        <div className="card">
          <table>
            <thead>
              <tr>
                <th>Contest</th>
                <th style={{ textAlign: 'right' }}>Current size</th>
                <th style={{ textAlign: 'right' }}>Joined</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {contests.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.name}</strong>
                    {c.description && <div style={{ color: 'var(--text-3)', fontSize: '0.82rem' }}>{c.description}</div>}
                    {c.announcements?.length > 0 && (
                      <div style={{ color: 'var(--amber)', fontSize: '0.74rem', marginTop: 4 }}>
                        {c.announcements.length} announcement{c.announcements.length === 1 ? '' : 's'}
                      </div>
                    )}
                  </td>
                  <td className="mono" style={{ textAlign: 'right' }}>{c.currentSize}{c.sizeLocked && ' 🔒'}</td>
                  <td className="mono" style={{ textAlign: 'right' }}>{c.participantCount}</td>
                  <td>
                    <span className={`badge ${c.status.toLowerCase()}`}>{c.status}</span>
                    {c.prizesDistributed && <span style={{ color: 'var(--green)', marginLeft: 6, fontSize: '0.78rem' }}>paid</span>}
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => setPreviewSize(c.id)}>Prizes</button>{' '}
                    <button className="btn btn-ghost btn-sm" onClick={() => setAnnounceFor(c.id)}>📣 Announce</button>{' '}
                    {c.status === 'LOCKED' && !c.prizesDistributed && (
                      <button className="btn btn-ghost btn-sm" onClick={() => distribute(c)}
                              style={{ color: 'var(--green)' }}>Pay out</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create contest */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)}>
        <h3>New contest</h3>
        <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 4, marginBottom: 14 }}>
          The contest pool starts at the size below and doubles automatically each time it fills.
          When the match starts, the size locks and prizes pay out according to the final breakup.
        </p>

        <div className="form-row">
          <label>Name</label>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                 placeholder="Grand League, Mega Contest…" autoFocus />
        </div>
        <div className="form-row">
          <label>Description <span style={{ color: 'var(--text-3)' }}>(optional)</span></label>
          <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>
        <div className="form-row">
          <label>Initial pool size</label>
          <select value={form.initialSize}
                  onChange={(e) => setForm({ ...form, initialSize: parseInt(e.target.value, 10) })}>
            <option value={10}>10 (testing)</option>
            <option value={1000}>1,000 (standard)</option>
            <option value={5000}>5,000</option>
            <option value={10000}>10,000</option>
          </select>
        </div>

        {/* Inline prize-breakup preview */}
        <BreakupPreview size={form.initialSize} />

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18 }}>
          <button className="btn btn-ghost" onClick={() => setCreateOpen(false)}>Cancel</button>
          <button className="btn btn-primary" onClick={create}>Create</button>
        </div>
      </Modal>

      {/* Prize preview modal */}
      {previewSize && (
        <PrizePreviewModal contestId={previewSize} onClose={() => setPreviewSize(null)} />
      )}

      {/* Announcement modal */}
      {announceFor && (
        <AnnounceModal contestId={announceFor}
                       onClose={() => setAnnounceFor(null)}
                       onDone={() => { setAnnounceFor(null); contestApi.listForMatch(matchId).then(setContests); }} />
      )}
    </>
  );
}

/* Shared inline preview using a fake contest with the entered size.
   We could call /prize-breakup but it needs a real contest id; for the
   create form we just compute the same breakup locally for the preview. */
function BreakupPreview({ size }) {
  // Mirror the server's computation so admin sees what'll be created.
  const tiers = computeBreakup(size);
  return (
    <div style={{ padding: 12, background: 'var(--surface-2)', borderRadius: 'var(--r-md)' }}>
      <div className="eyebrow" style={{ marginBottom: 8 }}>Prize breakup preview</div>
      {tiers.map((t, i) => (
        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: '0.88rem' }}>
          <span>Rank {t.from === t.to ? t.from : `${t.from}-${t.to}`}</span>
          <span className="mono" style={{ fontWeight: 600 }}>
            {t.consolation ? `${t.coins} runs` : `₹${t.amount.toFixed(2)}`}
          </span>
        </div>
      ))}
    </div>
  );
}

function PrizePreviewModal({ contestId, onClose }) {
  const [breakup, setBreakup] = useState(null);
  useEffect(() => {
    contestApi.prizeBreakup(contestId).then(setBreakup).catch(() => setBreakup({ tiers: [] }));
  }, [contestId]);
  return (
    <Modal open onClose={onClose}>
      <h3>Prize breakup</h3>
      <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 4, marginBottom: 12 }}>
        For the contest's current size of <strong>{breakup?.size ?? '…'}</strong>.
        {breakup?.size && <span> Updates as more users join, and locks when the match starts.</span>}
      </p>
      {!breakup && <Spinner />}
      {breakup && (
        <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--r-md)' }}>
          {breakup.tiers.map((t, i) => (
            <div key={i} style={{
              display: 'flex', justifyContent: 'space-between',
              padding: '10px 14px', borderBottom: i < breakup.tiers.length - 1 ? '1px solid var(--border)' : 'none',
            }}>
              <span>Rank {t.fromRank === t.toRank ? t.fromRank : `${t.fromRank}-${t.toRank}`}</span>
              <span className="mono" style={{ fontWeight: 600 }}>
                {t.consolation ? `${t.gameCoinAmount} runs` : `₹${Number(t.realMoneyAmount).toFixed(2)}`}
              </span>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
        <button className="btn btn-ghost" onClick={onClose}>Close</button>
      </div>
    </Modal>
  );
}

function AnnounceModal({ contestId, onClose, onDone }) {
  const toast = useToast();
  const [message, setMessage] = useState('');
  const post = async () => {
    if (!message.trim()) return toast.error('Message is required');
    try {
      await adminApi.announceContest(contestId, { message });
      toast.success('Announcement posted');
      onDone();
    } catch (e) { toast.error(e.message); }
  };
  return (
    <Modal open onClose={onClose}>
      <h3>Post announcement</h3>
      <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 4, marginBottom: 12 }}>
        Shown to every user on the contest detail page. Use for rule clarifications, weather updates, etc.
      </p>
      <div className="form-row">
        <textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)}
                  placeholder="Toss delayed by 30 min — entries still open." />
      </div>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={post}>Post</button>
      </div>
    </Modal>
  );
}

/* Local mirror of PrizeBreakupService.compute() — kept short for preview. */
function computeBreakup(size) {
  if (size === 10) {
    return [
      { from: 1, to: 1, amount: 4.5 },
      { from: 2, to: 2, amount: 1.0 },
      { from: 3, to: 10, consolation: true, coins: 10 },
    ];
  }
  const scale = size / 1000;
  const s1 = Math.max(0, Math.round(50 * scale));
  const s2 = Math.max(0, Math.round(50 * scale));
  const s3 = Math.max(0, Math.round(100 * scale));
  const tiers = [];
  let cursor = 1;
  if (s1 > 0) { tiers.push({ from: cursor, to: cursor + s1 - 1, amount: 9.0 }); cursor += s1; }
  if (s2 > 0) { tiers.push({ from: cursor, to: cursor + s2 - 1, amount: 4.5 }); cursor += s2; }
  if (s3 > 0) { tiers.push({ from: cursor, to: cursor + s3 - 1, amount: 1.0 }); cursor += s3; }
  if (cursor <= size) tiers.push({ from: cursor, to: size, consolation: true, coins: 10 });
  return tiers;
}
