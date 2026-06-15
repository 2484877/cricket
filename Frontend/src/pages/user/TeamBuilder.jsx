import TeamPreview from './TeamPreview';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Shell from '../../components/Shell';
import { Spinner } from '../../components/UI';
import { matchApi, teamApi } from '../../api/endpoints';
import { useToast } from '../../context/ToastContext';

const ROLE_LIMITS = {
  WICKET_KEEPER: [1, 4],
  BATSMAN:       [3, 6],
  ALL_ROUNDER:   [1, 4],
  BOWLER:        [3, 6],
};
const TOTAL_PLAYERS = 11;
const CREDIT_BUDGET = 100;

export default function TeamBuilder() {
  const { matchId, teamId } = useParams();
  const nav = useNavigate();
  const toast = useToast();

  const [match,      setMatch]      = useState(null);
  const [editing,    setEditing]    = useState(null);
  const [teamName,   setTeamName]   = useState('My Team');
  const [selected,   setSelected]   = useState(new Set());
  const [captain,    setCaptain]    = useState(null);
  const [viceCaptain,setViceCaptain]= useState(null);
  const [busy,       setBusy]       = useState(false);
  const [previewOpen,setPreviewOpen]= useState(false);
  const [filter,     setFilter]     = useState('ALL');

  useEffect(() => {
    matchApi.get(matchId).then(setMatch).catch(() => setMatch({ error: true }));
    if (teamId) {
      teamApi.get(teamId).then((t) => {
        setEditing(t);
        setTeamName(t.teamName);
        setSelected(new Set(t.playerIds));
        setCaptain(t.captainId);
        setViceCaptain(t.viceCaptainId);
      }).catch(() => toast.error('Could not load team'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId, teamId]);

  const squad = match?.squad || [];

  const playersById = useMemo(() => {
    const m = {};
    squad.forEach((p) => { m[p.playerId] = p; });
    return m;
  }, [squad]);

  const visibleSquad = squad.filter((p) => {
    if (filter === 'ALL') return true;
    if (filter === 'A' || filter === 'B') return p.teamSide === filter;
    return p.role === filter;
  });

  const counts = useMemo(() => {
    const c = {
      WICKET_KEEPER: 0, BATSMAN: 0, ALL_ROUNDER: 0, BOWLER: 0,
      sideA: 0, sideB: 0, total: 0, credits: 0,
    };
    selected.forEach((pid) => {
      const p = playersById[pid];
      if (!p) return;
      c[p.role] = (c[p.role] || 0) + 1;
      if (p.teamSide === 'A') c.sideA++;
      else if (p.teamSide === 'B') c.sideB++;
      c.total++;
      c.credits += p.credits || 0;
    });
    return c;
  }, [selected, playersById]);

  const remainingCredits = CREDIT_BUDGET - counts.credits;

  // Whether the match has already started — team edits are locked
  const matchStarted = match && match.status !== 'UPCOMING';

  const toggle = (p) => {
    if (matchStarted) return;   // silently block changes after start
    const next = new Set(selected);
    if (next.has(p.playerId)) {
      next.delete(p.playerId);
      if (captain     === p.playerId) setCaptain(null);
      if (viceCaptain === p.playerId) setViceCaptain(null);
    } else {
      if (next.size >= TOTAL_PLAYERS) { toast.error('Maximum 11 players'); return; }
      const [, max] = ROLE_LIMITS[p.role] || [0, 11];
      if ((counts[p.role] || 0) >= max) {
        toast.error(`Max ${max} ${p.role.replace('_', ' ').toLowerCase()}s`);
        return;
      }
      if ((p.credits || 0) > remainingCredits) { toast.error('Not enough credits'); return; }
      next.add(p.playerId);
    }
    setSelected(next);
  };

  const errors = (() => {
    const e = [];
    if (counts.total !== TOTAL_PLAYERS) e.push(`Pick exactly 11 (currently ${counts.total})`);
    Object.entries(ROLE_LIMITS).forEach(([role, [min, max]]) => {
      const have = counts[role] || 0;
      if (have < min) e.push(`At least ${min} ${role.replace('_', ' ').toLowerCase()}`);
      if (have > max) e.push(`At most ${max} ${role.replace('_', ' ').toLowerCase()}`);
    });
    if (counts.sideA < 4) e.push(`At least 4 from ${match?.teamAShortName || 'Team A'}`);
    if (counts.sideB < 4) e.push(`At least 4 from ${match?.teamBShortName || 'Team B'}`);
    if (counts.credits > CREDIT_BUDGET) e.push(`Over budget by ${(counts.credits - CREDIT_BUDGET).toFixed(1)}`);
    if (counts.total === TOTAL_PLAYERS && !captain)    e.push('Pick a captain');
    if (counts.total === TOTAL_PLAYERS && !viceCaptain) e.push('Pick a vice-captain');
    if (captain && captain === viceCaptain) e.push('Captain and VC must differ');
    return e;
  })();

  const save = async () => {
    if (errors.length) { toast.error(errors[0]); return; }
    setBusy(true);
    try {
      const body = {
        matchId, teamName,
        playerIds: Array.from(selected),
        captainId: captain,
        viceCaptainId: viceCaptain,
      };
      if (editing) { await teamApi.update(editing.id, body); toast.success('Team updated'); }
      else         { await teamApi.create(body);              toast.success('Team saved'); }
      nav(`/matches/${matchId}`);
    } catch (e) { toast.error(e.message); }
    finally { setBusy(false); }
  };

  if (!match) return <Shell><Spinner /></Shell>;
  if (match.error) return <Shell><p>Match not found.</p></Shell>;

  // Players currently selected (for preview)
  const selectedPlayers = [...selected].map((id) => playersById[id]).filter(Boolean);

  return (
    <Shell>
      {/* ── Header ── */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <span className="eyebrow">
            {match.teamAShortName || match.teamAName} vs {match.teamBShortName || match.teamBName}
          </span>
          <h1 style={{ marginTop: 8 }}>
            {matchStarted ? 'View team' : editing ? 'Edit team' : 'Build your team'}
          </h1>
          {matchStarted && (
            <p style={{ color: 'var(--gold)', fontSize: '0.82rem', marginTop: 4 }}>
              🔒 Match started — team is locked
            </p>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {/* Preview always available once 11 players are chosen */}
          {counts.total === TOTAL_PLAYERS && (
            <button
              className="btn btn-ghost"
              onClick={() => setPreviewOpen(true)}
              style={{ color: 'var(--emerald-400)' }}
            >
              👁 Preview
            </button>
          )}
          {/* Save only available before match starts */}
          {!matchStarted && (
            <button
              className="btn btn-primary"
              onClick={save}
              disabled={busy || errors.length > 0}
            >
              {busy ? 'Saving…' : editing ? 'Update team' : 'Save team'}
            </button>
          )}
        </div>
      </div>

      {/* ── Summary bar ── */}
      <div className="team-summary" style={{ marginTop: 22 }}>
        <span className="item">Picks <strong>{counts.total}/{TOTAL_PLAYERS}</strong></span>
        <span className="item">{match.teamAShortName || 'A'} <strong>{counts.sideA}</strong></span>
        <span className="item">{match.teamBShortName || 'B'} <strong>{counts.sideB}</strong></span>
        <span className="item">WK <strong>{counts.WICKET_KEEPER}</strong></span>
        <span className="item">BAT <strong>{counts.BATSMAN}</strong></span>
        <span className="item">AR <strong>{counts.ALL_ROUNDER}</strong></span>
        <span className="item">BWL <strong>{counts.BOWLER}</strong></span>
        <span className="item" style={{ marginLeft: 'auto' }}>
          Credits left{' '}
          <strong style={{ color: remainingCredits >= 0 ? 'var(--emerald-400)' : 'var(--crimson-soft)' }}>
            {remainingCredits.toFixed(1)}
          </strong>
        </span>
      </div>

      {/* ── Validation banner ── */}
      {!matchStarted && errors.length > 0 && counts.total > 0 && (
        <div style={{
          padding: '10px 14px', marginBottom: 16,
          background: 'rgba(217,67,83,0.08)', border: '1px solid rgba(217,67,83,0.3)',
          borderRadius: 10, color: 'var(--crimson-soft)', fontSize: '0.85rem',
        }}>
          {errors[0]}
        </div>
      )}

      {/* ── Filters / team name — hidden when match already started ── */}
      {!matchStarted && (
        <div className="form-grid" style={{ marginBottom: 18 }}>
          <div className="form-row">
            <label>Team name</label>
            <input value={teamName} onChange={(e) => setTeamName(e.target.value)} />
          </div>
          <div className="form-row">
            <label>Filter</label>
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="ALL">All players</option>
              <option value="A">{match.teamAShortName || match.teamAName} only</option>
              <option value="B">{match.teamBShortName || match.teamBName} only</option>
              <option value="WICKET_KEEPER">Wicket-keepers</option>
              <option value="BATSMAN">Batsmen</option>
              <option value="ALL_ROUNDER">All-rounders</option>
              <option value="BOWLER">Bowlers</option>
            </select>
          </div>
        </div>
      )}

      {/* ── Squad list ── */}
      <div>
        {visibleSquad.map((p) => {
          const isSel = selected.has(p.playerId);
          return (
            <div key={p.playerId} className={`player-row ${isSel ? 'selected' : ''}`}
                 style={{ opacity: matchStarted && !isSel ? 0.4 : 1 }}>
              <input
                type="checkbox"
                checked={isSel}
                onChange={() => toggle(p)}
                disabled={matchStarted}
                style={{ accentColor: 'var(--emerald-500)' }}
              />
              <div>
                <div className="pname">{p.name}</div>
                <div className="prole">{p.role?.replace('_', ' ')}</div>
              </div>
              <div className="team-tag">{p.teamShortName || p.teamSide}</div>
              <div className="credits mono">{p.credits?.toFixed(1)}</div>
              <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                {isSel && !matchStarted && (
                  <>
                    <button
                      className={`btn btn-sm ${captain === p.playerId ? 'btn-primary' : 'btn-ghost'}`}
                      onClick={() => { setCaptain(p.playerId); if (viceCaptain === p.playerId) setViceCaptain(null); }}
                      title="Captain (2x points)"
                    >C</button>
                    <button
                      className={`btn btn-sm ${viceCaptain === p.playerId ? 'btn-primary' : 'btn-ghost'}`}
                      onClick={() => { setViceCaptain(p.playerId); if (captain === p.playerId) setCaptain(null); }}
                      title="Vice-captain (1.5x points)"
                    >VC</button>
                  </>
                )}
                {isSel && matchStarted && (
                  <div style={{ display: 'flex', gap: 4 }}>
                    {captain     === p.playerId && <span className="badge gold" style={{ padding: '2px 8px' }}>C</span>}
                    {viceCaptain === p.playerId && <span className="badge" style={{ padding: '2px 8px' }}>VC</span>}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {visibleSquad.length === 0 && <p style={{ color: 'var(--text-3)' }}>No players in this filter.</p>}
      </div>

      {/* ── Team Preview modal ── */}
      {previewOpen && (
        <TeamPreview
          match={match}
          team={{
            teamName,
            captainId: captain,
            viceCaptainId: viceCaptain,
            playerIds: [...selected],
          }}
          players={selectedPlayers}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </Shell>
  );
}