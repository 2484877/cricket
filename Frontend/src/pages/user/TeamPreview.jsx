import { useState } from 'react';

/**
 * TeamPreview — Dream11-style cricket field view with player positions.
 *
 * Props:
 *   match     : Match object (teamAShortName, teamBShortName, teamAName, teamBName)
 *   team      : FantasyTeam object (teamName, captainId, viceCaptainId, playerIds)
 *   players   : Array of SquadPlayer (playerId, name, role, teamSide, teamShortName,
 *               credits, points)  — pass the squad filtered to only selected players
 *   onClose   : () => void — called when user closes the preview
 *
 * Usage in TeamBuilder.jsx after selecting 11 players:
 *   <TeamPreview match={match} team={{captainId, viceCaptainId, playerIds:[...selected]}}
 *                players={selectedPlayers} onClose={() => setPreviewOpen(false)} />
 */

const ROLE_ORDER = ['WICKET_KEEPER', 'BATSMAN', 'ALL_ROUNDER', 'BOWLER'];
const ROLE_LABEL = { WICKET_KEEPER: 'WK', BATSMAN: 'BAT', ALL_ROUNDER: 'AR', BOWLER: 'BOWL' };

function initials(name) {
  return (name || '??').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
}

function effPoints(player, captainId, viceCaptainId) {
  const pts = player.points || 0;
  if (player.playerId === captainId)     return Math.round(pts * 2);
  if (player.playerId === viceCaptainId) return Math.round(pts * 1.5);
  return Math.round(pts);
}

function fmtPts(pts) {
  return pts === 0 ? '—' : `${pts}pts`;
}

export default function TeamPreview({ match, team, players, onClose }) {
  const [view, setView] = useState('field');   // 'field' | 'list'

  const byId = {};
  (players || []).forEach(p => { byId[p.playerId] = p; });

  const selectedPlayers = (team?.playerIds || []).map(id => byId[id]).filter(Boolean);

  const byRole = {};
  ROLE_ORDER.forEach(r => { byRole[r] = []; });
  selectedPlayers.forEach(p => {
    const r = p.role || 'BATSMAN';
    if (!byRole[r]) byRole[r] = [];
    byRole[r].push(p);
  });

  const totalPts = selectedPlayers.reduce((s, p) => s + effPoints(p, team?.captainId, team?.viceCaptainId), 0);
  const hasPoints = totalPts > 0;

  return (
    <div style={styles.overlay} onClick={onClose}>
      <div style={styles.card} onClick={e => e.stopPropagation()}>

        {/* ── Pitch SVG background ── */}
        <svg style={styles.pitchSvg} viewBox="0 0 400 580" preserveAspectRatio="xMidYMid slice">
          {/* Dark base */}
          <rect width="400" height="580" fill="#1a4a1a"/>
          {/* Radial grass glow */}
          <radialGradient id="grassGlow" cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor="#2d7a2d"/>
            <stop offset="60%" stopColor="#236a23"/>
            <stop offset="100%" stopColor="#1a4a1a"/>
          </radialGradient>
          <rect width="400" height="580" fill="url(#grassGlow)"/>
          {/* Mowing stripes */}
          {[0,1,2,3,4,5,6,7,8,9].map(i => (
            <rect key={i} x="0" y={i * 58} width="400" height="29"
                  fill={i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'transparent'}/>
          ))}
          {/* Outer boundary */}
          <ellipse cx="200" cy="290" rx="180" ry="255" fill="none"
                   stroke="rgba(255,255,255,0.25)" strokeWidth="1.5"/>
          {/* Inner 30-yard circle */}
          <ellipse cx="200" cy="290" rx="105" ry="150" fill="none"
                   stroke="rgba(255,255,255,0.18)" strokeWidth="1" strokeDasharray="6 4"/>
          {/* Pitch rectangle */}
          <rect x="170" y="210" width="60" height="160" rx="4"
                fill="rgba(210,180,130,0.2)" stroke="rgba(255,255,255,0.2)" strokeWidth="0.8"/>
          {/* Crease lines */}
          <line x1="160" y1="240" x2="240" y2="240" stroke="rgba(255,255,255,0.3)" strokeWidth="0.8"/>
          <line x1="160" y1="340" x2="240" y2="340" stroke="rgba(255,255,255,0.3)" strokeWidth="0.8"/>
          {/* Centre circle */}
          <circle cx="200" cy="290" r="14" fill="none"
                  stroke="rgba(255,255,255,0.2)" strokeWidth="0.8"/>
        </svg>

        {/* ── Header ── */}
        <div style={styles.header}>
          <div style={styles.teamBadge}>{match?.teamAShortName || 'A'}</div>
          <div style={{ textAlign: 'center' }}>
            <div style={styles.teamName}>{team?.teamName || 'My Team'}</div>
            {hasPoints && <div style={styles.ptsLabel}>{totalPts} pts</div>}
          </div>
          <div style={styles.teamBadge}>{match?.teamBShortName || 'B'}</div>
        </div>

        {/* ── View toggle ── */}
        <div style={styles.tabs}>
          {['field', 'list'].map(v => (
            <button key={v} style={{ ...styles.tabBtn, ...(view === v ? styles.tabActive : styles.tabInactive) }}
                    onClick={() => setView(v)}>
              {v === 'field' ? '⚽ Field' : '☰ List'}
            </button>
          ))}
        </div>

        {/* ── Field View ── */}
        {view === 'field' && (
          <div style={styles.fieldRows}>
            {ROLE_ORDER.map(role => {
              const row = byRole[role] || [];
              if (!row.length) return null;
              return (
                <div key={role} style={styles.row}>
                  {row.map(p => {
                    const isCap = p.playerId === team?.captainId;
                    const isVC  = p.playerId === team?.viceCaptainId;
                    const isWK  = p.role === 'WICKET_KEEPER';
                    const sideA = p.teamSide === 'A';
                    const pts   = effPoints(p, team?.captainId, team?.viceCaptainId);
                    return (
                      <div key={p.playerId} style={styles.slot}>
                        <div style={{
                          ...styles.avatar,
                          background: sideA
                            ? 'linear-gradient(140deg, #003f8a 0%, #1565c0 100%)'
                            : 'linear-gradient(140deg, #7f0000 0%, #c62828 100%)',
                        }}>
                          {initials(p.name)}
                          {isCap && <div style={{ ...styles.badge, background: '#f6c90e', color: '#1a1a1a' }}>C</div>}
                          {isVC  && <div style={{ ...styles.badge, background: '#fff', color: '#333' }}>VC</div>}
                          {isWK && !isCap && !isVC && (
                            <div style={{ ...styles.badge, ...styles.badgeWK }}>WK</div>
                          )}
                        </div>
                        <div style={styles.nameTag}>
                          <div style={styles.playerName}>
                            {p.name.split(' ').slice(-1)[0]}
                          </div>
                          <div style={styles.playerMeta}>
                            <span style={{ color: sideA ? '#90caf9' : '#ef9a9a' }}>
                              {p.teamShortName || (sideA ? match?.teamAShortName : match?.teamBShortName)}
                            </span>
                            {' · '}
                            <span style={{ color: 'rgba(255,255,255,0.65)' }}>{ROLE_LABEL[role]}</span>
                            {' '}
                            <span style={styles.ptsPill}>{fmtPts(pts)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        {/* ── List View ── */}
        {view === 'list' && (
          <div style={styles.listContainer}>
            {ROLE_ORDER.map(role => {
              const row = byRole[role] || [];
              if (!row.length) return null;
              return (
                <div key={role} style={{ marginBottom: 10 }}>
                  <div style={styles.roleHeading}>{ROLE_LABEL[role]}</div>
                  {row.map(p => {
                    const isCap = p.playerId === team?.captainId;
                    const isVC  = p.playerId === team?.viceCaptainId;
                    const sideA = p.teamSide === 'A';
                    const pts   = effPoints(p, team?.captainId, team?.viceCaptainId);
                    return (
                      <div key={p.playerId} style={styles.listRow}>
                        <div style={{
                          ...styles.listAvatar,
                          background: sideA
                            ? 'linear-gradient(135deg,#003f8a,#1565c0)'
                            : 'linear-gradient(135deg,#7f0000,#c62828)',
                        }}>
                          {initials(p.name)}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={styles.listName}>
                            {p.name}
                            {isCap && <span style={styles.badgeC}>C</span>}
                            {isVC  && <span style={styles.badgeVC}>VC</span>}
                          </div>
                          <div style={styles.listSub}>
                            <span style={{ color: sideA ? '#90caf9' : '#ef9a9a' }}>
                              {p.teamShortName || (sideA ? match?.teamAShortName : match?.teamBShortName)}
                            </span>
                            {' · '}{ROLE_LABEL[role]}
                            {' · '}{p.credits || '—'}cr
                          </div>
                        </div>
                        <div style={styles.listPts}>
                          <div style={{ color: '#f6c90e', fontSize: 15, fontWeight: 800 }}>{hasPoints ? pts : '—'}</div>
                          <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: 9 }}>pts</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}

        {/* ── Footer legend ── */}
        <div style={styles.footer}>
          <span style={styles.legend}><span style={{ ...styles.lDot, background: '#f6c90e', color: '#222' }}>C</span> Captain ×2</span>
          <span style={styles.legend}><span style={{ ...styles.lDot, background: '#fff', color: '#333' }}>VC</span> V-Captain ×1.5</span>
          <span style={styles.legend}><span style={{ ...styles.lDot, background: '#4fc3f7', color: '#01579b', fontSize: 7 }}>WK</span> Keeper</span>
        </div>

        {/* Close button */}
        <button style={styles.closeBtn} onClick={onClose}>✕</button>
      </div>
    </div>
  );
}

/* ── Styles ──────────────────────────────────────────────────── */
const styles = {
  overlay: {
    position: 'fixed', inset: 0, zIndex: 1000,
    background: 'rgba(0,0,0,0.75)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: '12px',
  },
  card: {
    position: 'relative', width: '100%', maxWidth: 420,
    maxHeight: '90vh', borderRadius: 20, overflow: 'hidden',
    background: '#1a4a1a', display: 'flex', flexDirection: 'column',
  },
  pitchSvg: {
    position: 'absolute', inset: 0, width: '100%', height: '100%',
    zIndex: 0,
  },
  header: {
    position: 'relative', zIndex: 2,
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '14px 14px 6px',
    background: 'linear-gradient(to bottom, rgba(0,0,0,0.65) 0%, transparent 100%)',
  },
  teamBadge: {
    background: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.25)',
    borderRadius: 6, padding: '3px 10px',
    fontFamily: "'Rajdhani', sans-serif", fontSize: 14, fontWeight: 700, color: '#fff',
  },
  teamName: {
    fontFamily: "'Rajdhani', sans-serif", fontSize: 16, fontWeight: 700,
    color: '#fff', letterSpacing: '0.04em',
  },
  ptsLabel: {
    fontSize: 11, fontWeight: 800, color: '#f6c90e', letterSpacing: '0.06em',
  },
  tabs: {
    position: 'relative', zIndex: 2,
    display: 'flex', justifyContent: 'center', gap: 6, padding: '6px 10px 0',
  },
  tabBtn: {
    fontSize: 10, fontWeight: 800, border: 'none', borderRadius: 14,
    padding: '4px 14px', cursor: 'pointer', letterSpacing: '0.05em',
    transition: 'all 0.15s',
  },
  tabActive:   { background: '#f6c90e', color: '#1a1a1a' },
  tabInactive: { background: 'rgba(255,255,255,0.15)', color: 'rgba(255,255,255,0.8)' },
  fieldRows: {
    position: 'relative', zIndex: 2, flex: 1,
    display: 'flex', flexDirection: 'column', justifyContent: 'space-evenly',
    padding: '10px 4px', overflowY: 'auto',
  },
  row: {
    display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 2,
  },
  slot: {
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
    width: 76, cursor: 'default',
  },
  avatar: {
    width: 50, height: 50, borderRadius: '50%',
    border: '2.5px solid rgba(255,255,255,0.65)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontFamily: "'Rajdhani', sans-serif", fontSize: 17, fontWeight: 700,
    color: '#fff', position: 'relative', flexShrink: 0,
  },
  badge: {
    position: 'absolute', top: -4, right: -4,
    width: 18, height: 18, borderRadius: '50%',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 9, fontWeight: 800, border: '1.5px solid rgba(0,0,0,0.3)',
  },
  badgeWK: {
    top: 'auto', bottom: -4, right: -4, background: '#4fc3f7',
    color: '#01579b', fontSize: 7,
  },
  nameTag: {
    background: 'rgba(0,0,0,0.72)', borderRadius: 6,
    padding: '2px 5px', maxWidth: 74, textAlign: 'center',
  },
  playerName: {
    color: '#fff', fontSize: 10.5, fontWeight: 700,
    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
    lineHeight: 1.3, letterSpacing: '0.02em',
  },
  playerMeta: {
    fontSize: 9, fontWeight: 600, lineHeight: 1.3,
  },
  ptsPill: {
    background: 'rgba(246,201,14,0.2)', border: '1px solid rgba(246,201,14,0.5)',
    borderRadius: 8, padding: '0 4px',
    color: '#f6c90e', fontSize: 8.5, fontWeight: 800,
  },
  listContainer: {
    position: 'relative', zIndex: 2, flex: 1,
    overflowY: 'auto', padding: '6px 12px',
  },
  roleHeading: {
    fontSize: 9, fontWeight: 800, letterSpacing: '0.1em',
    color: 'rgba(255,255,255,0.45)', padding: '2px 4px 5px',
    textTransform: 'uppercase',
  },
  listRow: {
    display: 'flex', alignItems: 'center', gap: 10,
    padding: '6px 10px', background: 'rgba(0,0,0,0.45)',
    borderRadius: 10, marginBottom: 5,
  },
  listAvatar: {
    width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontFamily: "'Rajdhani', sans-serif", fontSize: 13, fontWeight: 700, color: '#fff',
  },
  listName: {
    color: '#fff', fontSize: 12.5, fontWeight: 700,
    display: 'flex', alignItems: 'center', gap: 5,
  },
  listSub: {
    color: 'rgba(255,255,255,0.5)', fontSize: 10, fontWeight: 600, marginTop: 1,
  },
  listPts: {
    textAlign: 'right', flexShrink: 0,
  },
  badgeC: {
    background: '#f6c90e', color: '#1a1a1a',
    fontSize: 8, fontWeight: 800, borderRadius: 4, padding: '1px 5px',
  },
  badgeVC: {
    background: '#fff', color: '#333',
    fontSize: 8, fontWeight: 800, borderRadius: 4, padding: '1px 5px',
  },
  footer: {
    position: 'relative', zIndex: 2,
    display: 'flex', justifyContent: 'center', gap: 16,
    padding: '7px 14px',
    background: 'linear-gradient(to top, rgba(0,0,0,0.65) 0%, transparent 100%)',
  },
  legend: {
    display: 'flex', alignItems: 'center', gap: 5,
    fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.75)',
  },
  lDot: {
    width: 15, height: 15, borderRadius: '50%',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 8, fontWeight: 800, border: '1.5px solid rgba(0,0,0,0.2)',
    flexShrink: 0,
  },
  closeBtn: {
    position: 'absolute', top: 10, right: 10, zIndex: 10,
    width: 28, height: 28, borderRadius: '50%',
    background: 'rgba(0,0,0,0.55)', border: '1px solid rgba(255,255,255,0.2)',
    color: '#fff', fontSize: 12, fontWeight: 700,
    cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
};