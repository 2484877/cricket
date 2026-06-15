import { useCallback, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Spinner, PhaseBadge, Modal } from '../components/UI';
import { matchApi } from '../api/endpoints';
import { useToast } from '../context/ToastContext';
import { fmtDateTime, toLocalInput } from '../utils/format';

import PhaseSetup from './match/PhaseSetup';
import PhaseToss  from './match/PhaseToss';
import PhaseLive  from './match/PhaseLive';
import PhaseDone  from './match/PhaseDone';

const PHASES = ['UPCOMING', 'TOSS', 'LIVE', 'COMPLETED'];

/**
 * Top-level match page. Picks the right phase view based on match status.
 * Shared elements (header, phase bar, announcement strip, target/abandon)
 * stay here. The four phase-specific bodies live in pages/match/.
 */
export default function MatchDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const [match, setMatch] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ venue: '', startsAt: '' });
  const [endOpen, setEndOpen] = useState(false);
  const [superOverOpen, setSuperOverOpen] = useState(false);
  const [announceOpen, setAnnounceOpen] = useState(false);
  const [announceText, setAnnounceText] = useState('');

  const refresh = useCallback(async () => {
    try { setMatch(await matchApi.get(id)); }
    catch (e) { toast.error(e.message); }
  }, [id, toast]);

  useEffect(() => { refresh(); }, [refresh]);

  // Poll while LIVE so multiple admin tabs stay in sync.
  useEffect(() => {
    if (!match || match.status !== 'LIVE') return;
    const h = setInterval(refresh, 8000);
    return () => clearInterval(h);
  }, [match, refresh]);

  if (!match) return <Spinner />;

  const openEdit = () => {
    setEditForm({ venue: match.venue || '', startsAt: toLocalInput(match.startsAt) });
    setEditOpen(true);
  };

  const saveEdit = async () => {
    try {
      await matchApi.update(id, {
        venue: editForm.venue,
        startsAt: editForm.startsAt ? new Date(editForm.startsAt).toISOString() : null,
      });
      toast.success('Updated');
      setEditOpen(false);
      refresh();
    } catch (e) { toast.error(e.message); }
  };

  const del = async () => {
    if (!confirm('Delete this match? This cannot be undone.')) return;
    try { await matchApi.delete(id); toast.success('Deleted'); nav('/'); }
    catch (e) { toast.error(e.message); }
  };

  const announce = async () => {
    if (!announceText.trim()) return;
    try {
      await matchApi.announce(id, { message: announceText });
      toast.success('Announcement posted');
      setAnnounceText('');
      setAnnounceOpen(false);
      refresh();
    } catch (e) { toast.error(e.message); }
  };

  // Render the right phase body
  const Body = match.status === 'UPCOMING' ? PhaseSetup
             : match.status === 'TOSS'     ? PhaseToss
             : match.status === 'LIVE'     ? PhaseLive
             : PhaseDone;

  return (
    <div className="fade-in">
      <div className="page-header">
        <div>
          <span className="eyebrow">{match.tournamentName || 'One-off match'}</span>
          <h1 style={{ marginTop: 6 }}>
            {match.teamA.name} <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>vs</span> {match.teamB.name}
          </h1>
          <div style={{ display: 'flex', gap: 14, marginTop: 6, color: 'var(--text-3)', fontSize: '0.88rem', flexWrap: 'wrap' }}>
            <span><PhaseBadge status={match.status} /></span>
            {match.venue && <span>📍 {match.venue}</span>}
            <span>{fmtDateTime(match.startsAt)}</span>
            <span className="mono">{match.format} · {match.oversPerInnings} overs</span>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {match.status === 'UPCOMING' && (
            <>
              <button className="btn btn-ghost btn-sm" onClick={openEdit}>Edit details</button>
              <button className="btn btn-ghost btn-sm" onClick={del} style={{ color: 'var(--hot)' }}>Delete</button>
            </>
          )}
          {(match.status === 'LIVE' || match.status === 'TOSS') && (
            <button className="btn btn-ghost btn-sm" onClick={() => setAnnounceOpen(true)}>+ Announcement</button>
          )}
          {match.status !== 'COMPLETED' && match.status !== 'ABANDONED' && (
            <button className="btn btn-ghost btn-sm" onClick={() => setEndOpen(true)}
                    style={{ color: 'var(--hot)' }}>End match</button>
          )}
          {/* Super Over offer: completed match, no winner, in a limited-overs format */}
          {match.status === 'COMPLETED' && !match.winnerTeamId && match.format !== 'TEST' && (
            <button className="btn btn-primary btn-sm" onClick={() => setSuperOverOpen(true)}>
              Start Super Over
            </button>
          )}
        </div>
      </div>

      {/* Phase wizard */}
      <div className="phase-bar">
        {PHASES.map((p, i) => {
          const currentIdx = PHASES.indexOf(match.status);
          const cls = match.status === p ? 'active'
                    : i < currentIdx ? 'done'
                    : '';
          return <div key={p} className={`phase ${cls}`}>{i + 1}. {p}</div>;
        })}
      </div>

      {/* Announcements strip (shown in TOSS/LIVE) */}
      {match.announcements && match.announcements.length > 0 && (
        <div style={{ marginBottom: 18 }}>
          {[...match.announcements].reverse().slice(0, 3).map((a, i) => (
            <div className="announcement" key={i}>
              {a.message}
              <div className="time">{fmtDateTime(a.postedAt)}</div>
            </div>
          ))}
        </div>
      )}

      <Body match={match} refresh={refresh} />

      {/* Edit modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)}>
        <h3>Edit match details</h3>
        <div className="form-row" style={{ marginTop: 14 }}>
          <label>Venue</label>
          <input value={editForm.venue} onChange={(e) => setEditForm({ ...editForm, venue: e.target.value })} />
        </div>
        <div className="form-row">
          <label>Starts at</label>
          <input type="datetime-local" value={editForm.startsAt}
                 onChange={(e) => setEditForm({ ...editForm, startsAt: e.target.value })} />
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" onClick={() => setEditOpen(false)}>Cancel</button>
          <button className="btn btn-primary" onClick={saveEdit}>Save</button>
        </div>
      </Modal>

      {/* End match modal */}
      <EndMatchModal open={endOpen} onClose={() => setEndOpen(false)} match={match}
                     onDone={(opensSuperOver) => {
                       setEndOpen(false);
                       refresh();
                       if (opensSuperOver) setSuperOverOpen(true);
                     }} />

      {/* Super Over modal */}
      <SuperOverModal open={superOverOpen} onClose={() => setSuperOverOpen(false)} match={match}
                      onDone={() => { setSuperOverOpen(false); refresh(); }} />

      {/* Announcement modal */}
      <Modal open={announceOpen} onClose={() => setAnnounceOpen(false)}>
        <h3>Post announcement</h3>
        <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 6, marginBottom: 14 }}>
          Visible to users alongside the live scorecard. Use for delays, weather, etc.
        </p>
        <div className="form-row">
          <textarea rows={3} value={announceText} onChange={(e) => setAnnounceText(e.target.value)}
                    placeholder="Rain delay — play to resume at 7:45 PM" />
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" onClick={() => setAnnounceOpen(false)}>Cancel</button>
          <button className="btn btn-primary" onClick={announce}>Post</button>
        </div>
      </Modal>
    </div>
  );
}

/* =============================================================
   End Match modal
   =============================================================
   One unified flow with four outcomes:

     - Completed: winner   → admin picks Team A / Team B
     - Completed: tie      → admin can choose to start a super over
                             immediately (limited overs only)
     - Completed: draw     → Test-match draw (only shown for TEST format)
     - Abandoned           → reason required, no winner

   We deliberately use plain radio + conditional fields rather than a wizard
   because the whole modal stays short and skim-able.
   ============================================================= */
function EndMatchModal({ open, onClose, match, onDone }) {
  const toast = useToast();
  const [outcome, setOutcome] = useState('COMPLETED_WIN');
  const [winnerTeamId, setWinnerTeamId] = useState('');
  const [summary, setSummary] = useState('');
  const [reason, setReason] = useState('');
  const [openSuperOver, setOpenSuperOver] = useState(true);

  // Reset state every time the modal opens.
  useEffect(() => {
    if (open) {
      setOutcome('COMPLETED_WIN');
      setWinnerTeamId(match.teamA.teamId);
      setSummary('');
      setReason('');
      setOpenSuperOver(true);
    }
  }, [open, match]);

  if (!open) return null;

  const isLimitedOvers = match.format !== 'TEST';

  const submit = async () => {
    try {
      const body = { outcome };
      if (outcome === 'COMPLETED_WIN') body.winnerTeamId = winnerTeamId;
      if (summary.trim()) body.summary = summary.trim();
      if (outcome === 'ABANDONED') {
        if (!reason.trim()) return toast.error('Reason is required');
        body.reason = reason.trim();
      }
      await matchApi.endMatch(match.id, body);
      toast.success('Match ended');
      // If admin picked TIE and opted to start a super over immediately,
      // signal that back to MatchDetail so it opens the next modal.
      const cascade = outcome === 'COMPLETED_TIE' && openSuperOver && isLimitedOvers;
      onDone(cascade);
    } catch (e) { toast.error(e.message); }
  };

  return (
    <Modal open={open} onClose={onClose}>
      <h3>End match</h3>
      <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 4, marginBottom: 14 }}>
        Choose how the match ends. Completed matches can have a winner or be a tie/draw;
        abandoned matches have no result.
      </p>

      <div className="form-row">
        <label>Outcome</label>
        <div style={{ display: 'grid', gap: 6 }}>
          <RadioRow checked={outcome === 'COMPLETED_WIN'} onClick={() => setOutcome('COMPLETED_WIN')}
                    label="Completed — a team won" />
          {isLimitedOvers && (
            <RadioRow checked={outcome === 'COMPLETED_TIE'} onClick={() => setOutcome('COMPLETED_TIE')}
                      label="Completed — tied (scores level)" />
          )}
          {!isLimitedOvers && (
            <RadioRow checked={outcome === 'COMPLETED_DRAW'} onClick={() => setOutcome('COMPLETED_DRAW')}
                      label="Completed — drawn (Test, ran out of time)" />
          )}
          <RadioRow checked={outcome === 'ABANDONED'} onClick={() => setOutcome('ABANDONED')}
                    label="Abandoned — no result" danger />
        </div>
      </div>

      {outcome === 'COMPLETED_WIN' && (
        <div className="form-row">
          <label>Winner</label>
          <select value={winnerTeamId} onChange={(e) => setWinnerTeamId(e.target.value)}>
            <option value={match.teamA.teamId}>{match.teamA.name}</option>
            <option value={match.teamB.teamId}>{match.teamB.name}</option>
          </select>
        </div>
      )}

      {outcome === 'ABANDONED' && (
        <div className="form-row">
          <label>Reason</label>
          <input value={reason} onChange={(e) => setReason(e.target.value)}
                 placeholder="Rain, light fading, crowd trouble..." />
        </div>
      )}

      {outcome !== 'ABANDONED' && (
        <div className="form-row">
          <label>Result summary <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(optional)</span></label>
          <input value={summary} onChange={(e) => setSummary(e.target.value)}
                 placeholder={defaultSummaryHint(outcome, match, winnerTeamId)} />
        </div>
      )}

      {/* Super Over follow-up offer for ties */}
      {outcome === 'COMPLETED_TIE' && isLimitedOvers && (
        <div style={{
          padding: '10px 12px', background: 'var(--amber-soft)', color: 'var(--amber)',
          borderRadius: 'var(--r-md)', fontSize: '0.85rem', marginBottom: 14,
        }}>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: 0, cursor: 'pointer' }}>
            <input type="checkbox" checked={openSuperOver}
                   onChange={(e) => setOpenSuperOver(e.target.checked)} />
            <span><strong>Start a Super Over</strong> immediately after ending the match.</span>
          </label>
          <p style={{ marginTop: 6, color: 'var(--text-2)' }}>
            You can also start it later from the match header. Uncheck if the match should just end as a tie.
          </p>
        </div>
      )}

      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className={outcome === 'ABANDONED' ? 'btn btn-warn' : 'btn btn-primary'} onClick={submit}>
          {outcome === 'ABANDONED' ? 'Abandon match' : 'End match'}
        </button>
      </div>
    </Modal>
  );
}

function RadioRow({ checked, onClick, label, danger }) {
  return (
    <button type="button" onClick={onClick} style={{
      display: 'flex', alignItems: 'center', gap: 10,
      padding: '10px 12px', borderRadius: 'var(--r-md)',
      border: '1px solid', borderColor: checked ? (danger ? 'var(--hot)' : 'var(--text-0)') : 'var(--border)',
      background: checked ? (danger ? 'var(--hot-soft)' : 'var(--surface-2)') : 'var(--surface-0)',
      cursor: 'pointer', textAlign: 'left',
      color: danger && checked ? 'var(--hot-strong)' : 'var(--text-0)',
      fontWeight: checked ? 600 : 500,
    }}>
      <span style={{
        width: 16, height: 16, borderRadius: '50%',
        border: '2px solid', borderColor: checked ? (danger ? 'var(--hot)' : 'var(--text-0)') : 'var(--border-strong)',
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
      }}>
        {checked && <span style={{ width: 8, height: 8, borderRadius: '50%', background: danger ? 'var(--hot)' : 'var(--text-0)' }} />}
      </span>
      {label}
    </button>
  );
}

function defaultSummaryHint(outcome, match, winnerTeamId) {
  if (outcome === 'COMPLETED_WIN') {
    const w = winnerTeamId === match.teamA.teamId ? match.teamA.name : match.teamB.name;
    return `e.g. "${w} won by X runs"`;
  }
  if (outcome === 'COMPLETED_TIE') return 'Defaults to "Match tied"';
  if (outcome === 'COMPLETED_DRAW') return 'Defaults to "Match drawn"';
  return '';
}

/* =============================================================
   Super Over nomination modal
   =============================================================
   Admin picks 3 batters + 1 bowler per team. Validation:
     - Each list of 3 batters distinct
     - Bowler not in the batter list (allowed by ICC actually, but unusual;
       we don't enforce it)
     - For chained super overs: prior dismissed batters & prior used bowlers
       are hidden from the picker
   ============================================================= */
function SuperOverModal({ open, onClose, match, onDone }) {
  const toast = useToast();
  const [teamA, setTeamA] = useState({ batterIds: [], bowlerId: '' });
  const [teamB, setTeamB] = useState({ batterIds: [], bowlerId: '' });

  useEffect(() => {
    if (open) {
      setTeamA({ batterIds: [], bowlerId: '' });
      setTeamB({ batterIds: [], bowlerId: '' });
    }
  }, [open]);

  if (!open) return null;

  const submit = async () => {
    if (teamA.batterIds.length !== 3 || teamB.batterIds.length !== 3)
      return toast.error('Each team needs exactly 3 nominated batters');
    if (!teamA.bowlerId || !teamB.bowlerId)
      return toast.error('Each team needs a nominated bowler');
    try {
      await matchApi.startSuperOver(match.id, {
        teamA: { teamId: match.teamA.teamId, ...teamA },
        teamB: { teamId: match.teamB.teamId, ...teamB },
      });
      toast.success('Super Over started');
      onDone();
    } catch (e) { toast.error(e.message); }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 720, width: '100%' }}>
        <h3>Start Super Over</h3>
        <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 4, marginBottom: 14 }}>
          Each team nominates exactly 3 batters and 1 bowler. The team that batted second bats first
          in the Super Over. Innings ends at 6 legal balls OR 2 wickets.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <TeamNomination team={match.teamA}
                          dismissedIds={match.superOverDismissed?.[match.teamA.teamId] || []}
                          usedBowlerIds={match.superOverBowlersUsed?.[match.teamA.teamId] || []}
                          nomination={teamA} onChange={setTeamA} />
          <TeamNomination team={match.teamB}
                          dismissedIds={match.superOverDismissed?.[match.teamB.teamId] || []}
                          usedBowlerIds={match.superOverBowlersUsed?.[match.teamB.teamId] || []}
                          nomination={teamB} onChange={setTeamB} />
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18 }}>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={submit}>Start Super Over</button>
        </div>
      </div>
    </div>
  );
}

function TeamNomination({ team, dismissedIds, usedBowlerIds, nomination, onChange }) {
  // Pool comes from the playing XI minus anyone ineligible (dismissed in a
  // prior super over for the same team).
  const xiPlayers = team.playingXi.map((pid) => {
    const sp = team.squad.find((p) => p.playerId === pid);
    return sp ? { ...sp, ineligible: dismissedIds.includes(pid) } : null;
  }).filter(Boolean);

  const bowlerPool = xiPlayers.filter((p) => !usedBowlerIds.includes(p.playerId));

  const toggleBatter = (pid) => {
    if (nomination.batterIds.includes(pid)) {
      onChange({ ...nomination, batterIds: nomination.batterIds.filter((x) => x !== pid) });
    } else {
      if (nomination.batterIds.length >= 3) return;
      onChange({ ...nomination, batterIds: [...nomination.batterIds, pid] });
    }
  };

  return (
    <div>
      <h4 style={{ marginBottom: 8 }}>{team.name}</h4>
      <div className="eyebrow" style={{ marginBottom: 6 }}>Batters ({nomination.batterIds.length}/3)</div>
      <div style={{ maxHeight: 180, overflowY: 'auto', border: '1px solid var(--border)',
                    borderRadius: 'var(--r-md)', padding: 4, marginBottom: 12 }}>
        {xiPlayers.map((p) => {
          const sel = nomination.batterIds.includes(p.playerId);
          const order = sel ? nomination.batterIds.indexOf(p.playerId) + 1 : null;
          return (
            <button key={p.playerId} type="button"
                    onClick={() => !p.ineligible && toggleBatter(p.playerId)}
                    disabled={p.ineligible}
                    style={{
                      width: '100%', display: 'flex', alignItems: 'center', gap: 8,
                      padding: '6px 8px', border: 'none', borderRadius: 'var(--r-sm)',
                      background: sel ? 'var(--hot-soft)' : 'transparent',
                      color: p.ineligible ? 'var(--text-3)' : 'var(--text-0)',
                      cursor: p.ineligible ? 'not-allowed' : 'pointer',
                      textAlign: 'left',
                    }}>
              <span style={{
                width: 22, height: 22, borderRadius: '50%', flexShrink: 0,
                background: sel ? 'var(--hot)' : 'var(--surface-3)',
                color: sel ? '#fff' : 'var(--text-2)',
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '0.72rem', fontWeight: 700,
              }}>{order || ''}</span>
              <span style={{ flex: 1, fontSize: '0.88rem' }}>
                {p.name}
                {p.ineligible && <span style={{ marginLeft: 6, fontSize: '0.74rem' }}>(dismissed earlier)</span>}
              </span>
            </button>
          );
        })}
      </div>

      <div className="form-row">
        <label>Bowler</label>
        <select value={nomination.bowlerId} onChange={(e) => onChange({ ...nomination, bowlerId: e.target.value })}>
          <option value="">— pick —</option>
          {bowlerPool.map((p) => (
            <option key={p.playerId} value={p.playerId}>
              {p.name} {usedBowlerIds.includes(p.playerId) ? '(already bowled)' : ''}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
