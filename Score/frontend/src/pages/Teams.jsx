import { useEffect, useMemo, useState } from 'react';
import { Spinner, Empty, Modal } from '../components/UI';
import { teamApi, squadApi, playerApi } from '../api/endpoints';
import { useToast } from '../context/ToastContext';
import { Avatar } from './Players';

const emptyTeam = { name: '', shortName: '', country: '', logoUrl: '' };

export default function Teams() {
  const toast = useToast();
  const [teams, setTeams] = useState(null);
  const [modal, setModal] = useState(null);    // 'new' | { id, ...team } | { id, squad: true, name }
  const [form, setForm] = useState(emptyTeam);

  const load = () => teamApi.list().then(setTeams).catch(() => setTeams([]));
  useEffect(() => { load(); }, []);

  const openNew = () => { setForm(emptyTeam); setModal('new'); };
  const openEdit = (t) => {
    setForm({ name: t.name, shortName: t.shortName || '', country: t.country || '', logoUrl: t.logoUrl || '' });
    setModal({ id: t.id });
  };
  const openSquad = (t) => setModal({ id: t.id, squad: true, name: t.name });

  const saveTeam = async () => {
    try {
      if (modal === 'new') await teamApi.create(form);
      else await teamApi.update(modal.id, form);
      toast.success('Saved');
      setModal(null); load();
    } catch (e) { toast.error(e.message); }
  };

  const del = async (t) => {
    if (!confirm(`Delete ${t.name}? Its squad will also be removed.`)) return;
    try { await teamApi.delete(t.id); toast.success('Deleted'); load(); }
    catch (e) { toast.error(e.message); }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <span className="eyebrow">Catalog</span>
          <h1 style={{ marginTop: 6 }}>Teams</h1>
        </div>
        <button className="btn btn-primary" onClick={openNew}>+ New team</button>
      </div>

      <div className="card">
        {!teams && <Spinner />}
        {teams && teams.length === 0 && <Empty title="No teams yet" hint="Add a team, then assign its squad from the global player list." />}
        {teams && teams.length > 0 && (
          <table>
            <thead>
              <tr><th>Name</th><th>Short</th><th>Country</th><th></th></tr>
            </thead>
            <tbody>
              {teams.map((t) => (
                <tr key={t.id} className="row-hover">
                  <td><strong>{t.name}</strong></td>
                  <td className="mono" style={{ color: 'var(--text-2)' }}>{t.shortName || '—'}</td>
                  <td style={{ color: 'var(--text-2)' }}>{t.country || '—'}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => openSquad(t)}>Squad</button>{' '}
                    <button className="btn btn-ghost btn-sm" onClick={() => openEdit(t)}>Edit</button>{' '}
                    <button className="btn btn-ghost btn-sm" onClick={() => del(t)} style={{ color: 'var(--hot)' }}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Team add/edit */}
      <Modal open={modal === 'new' || (modal && !modal.squad)} onClose={() => setModal(null)}>
        <h3>{modal === 'new' ? 'New team' : 'Edit team'}</h3>
        <div className="form-row" style={{ marginTop: 14 }}>
          <label>Name</label>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </div>
        <div className="form-grid">
          <div className="form-row">
            <label>Short name</label>
            <input value={form.shortName} onChange={(e) => setForm({ ...form, shortName: e.target.value })} placeholder="MI" />
          </div>
          <div className="form-row">
            <label>Country</label>
            <input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} placeholder="India" />
          </div>
        </div>
        <div className="form-row">
          <label>Logo URL</label>
          <input value={form.logoUrl} onChange={(e) => setForm({ ...form, logoUrl: e.target.value })} />
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
          <button className="btn btn-primary" onClick={saveTeam}>Save</button>
        </div>
      </Modal>

      {/* Squad editor */}
      {modal?.squad && <SquadEditor teamId={modal.id} teamName={modal.name} onClose={() => setModal(null)} />}
    </>
  );
}

/* ===========================================================
   Squad editor — search & add from the global player list
   ===========================================================
   Two stacked panels:
     1. Selected squad (top) — players currently in the squad, with
        Captain/WK toggles and remove buttons.
     2. Add players (bottom) — search the global player catalog and
        click any row to add it to the squad above.
*/
function SquadEditor({ teamId, teamName, onClose }) {
  const toast = useToast();
  const [members, setMembers] = useState([]);    // resolved squad rows
  const [allPlayers, setAllPlayers] = useState([]); // search results
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Load squad on open
  useEffect(() => {
    squadApi.get(teamId).then((s) => setMembers(s.players || [])).catch(() => setMembers([]))
            .finally(() => setLoading(false));
  }, [teamId]);

  // Debounced search of global player list
  useEffect(() => {
    const h = setTimeout(() => {
      playerApi.list(search || null).then(setAllPlayers).catch(() => setAllPlayers([]));
    }, 200);
    return () => clearTimeout(h);
  }, [search]);

  // Fast lookup of already-added player ids so the picker can hide them
  const inSquadIds = useMemo(() => new Set(members.map((m) => m.playerId)), [members]);

  const add = (p) => {
    if (inSquadIds.has(p.id)) return;
    setMembers([...members, {
      playerId: p.id,
      name: p.name,
      role: p.role,
      photoUrl: p.photoUrl,
      battingStyle: p.battingStyle,
      bowlingStyle: p.bowlingStyle,
      captain: false,
      wicketKeeper: false,
    }]);
  };

  const remove = (playerId) => setMembers(members.filter((m) => m.playerId !== playerId));

  const toggleCaptain = (playerId) => setMembers(members.map((m) => ({
    ...m, captain: m.playerId === playerId ? !m.captain : false,
  })));

  const toggleWk = (playerId) => setMembers(members.map((m) => ({
    ...m, wicketKeeper: m.playerId === playerId ? !m.wicketKeeper : m.wicketKeeper,
  })));

  const save = async () => {
    const captains = members.filter((m) => m.captain).length;
    if (captains > 1) return toast.error('Only one captain allowed');
    try {
      await squadApi.upsert({
        teamId,
        players: members.map((m) => ({
          playerId: m.playerId,
          captain: !!m.captain,
          wicketKeeper: !!m.wicketKeeper,
        })),
      });
      toast.success('Squad saved');
      onClose();
    } catch (e) { toast.error(e.message); }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}
           style={{ maxWidth: 880, width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <h3>Squad — {teamName}</h3>
          <span className="eyebrow">{members.length} {members.length === 1 ? 'player' : 'players'}</span>
        </div>
        <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 6, marginBottom: 14 }}>
          Add at least 11 players. You'll pick the 11 playing in each match during the toss phase.
        </p>

        {loading && <Spinner />}
        {!loading && (
          <>
            {/* Selected squad */}
            <div style={{ marginBottom: 18 }}>
              <h4 style={{ marginBottom: 8, fontSize: '0.78rem', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-3)' }}>
                In squad
              </h4>
              <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--r-md)', maxHeight: 250, overflowY: 'auto' }}>
                {members.length === 0 ? (
                  <div className="empty" style={{ padding: '24px 12px' }}>
                    <p>No players in the squad yet. Search below and click to add.</p>
                  </div>
                ) : members.map((m) => (
                  <div key={m.playerId} style={{
                    display: 'grid',
                    gridTemplateColumns: '36px 1fr auto auto auto',
                    gap: 10, alignItems: 'center',
                    padding: '8px 12px', borderBottom: '1px solid var(--border)',
                    background: m.captain ? 'var(--amber-soft)' : 'transparent',
                  }}>
                    <Avatar url={m.photoUrl} name={m.name} />
                    <div>
                      <div style={{ fontWeight: 600 }}>{m.name}</div>
                      <div style={{ color: 'var(--text-3)', fontSize: '0.74rem' }}>{m.role}</div>
                    </div>
                    <label style={{ display: 'flex', gap: 4, fontSize: '0.78rem', cursor: 'pointer', margin: 0 }}>
                      <input type="checkbox" checked={m.captain} onChange={() => toggleCaptain(m.playerId)} />
                      C
                    </label>
                    <label style={{ display: 'flex', gap: 4, fontSize: '0.78rem', cursor: 'pointer', margin: 0 }}>
                      <input type="checkbox" checked={m.wicketKeeper} onChange={() => toggleWk(m.playerId)} />
                      WK
                    </label>
                    <button className="btn btn-ghost btn-sm" onClick={() => remove(m.playerId)}
                            style={{ padding: '3px 8px' }}>×</button>
                  </div>
                ))}
              </div>
            </div>

            {/* Add from global list */}
            <div>
              <h4 style={{ marginBottom: 8, fontSize: '0.78rem', letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-3)' }}>
                Add player
              </h4>
              <input
                type="text"
                placeholder="Search by name…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                autoFocus
                style={{ marginBottom: 8 }}
              />
              <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--r-md)', maxHeight: 260, overflowY: 'auto' }}>
                {allPlayers.length === 0 && (
                  <div className="empty" style={{ padding: '24px 12px' }}>
                    <p>{search ? 'No matches.' : 'No players in the catalog yet.'}</p>
                  </div>
                )}
                {allPlayers.filter((p) => !inSquadIds.has(p.id)).map((p) => (
                  <button key={p.id} onClick={() => add(p)} style={{
                    width: '100%', textAlign: 'left',
                    display: 'grid', gridTemplateColumns: '32px 1fr auto auto',
                    gap: 10, alignItems: 'center',
                    padding: '8px 12px', borderBottom: '1px solid var(--border)',
                    background: 'transparent', border: 'none', cursor: 'pointer',
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'var(--surface-2)'}
                  onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}>
                    <Avatar url={p.photoUrl} name={p.name} size={28} />
                    <span style={{ fontWeight: 500 }}>{p.name}</span>
                    <span style={{ color: 'var(--text-3)', fontSize: '0.74rem' }}>{p.role}</span>
                    <span className="btn btn-ghost btn-sm" style={{ padding: '3px 8px' }}>+ Add</span>
                  </button>
                ))}
                {allPlayers.filter((p) => !inSquadIds.has(p.id)).length === 0 && allPlayers.length > 0 && (
                  <div className="empty" style={{ padding: '24px 12px' }}>
                    <p>All matching players are already in the squad.</p>
                  </div>
                )}
              </div>
              <p style={{ color: 'var(--text-3)', fontSize: '0.78rem', marginTop: 8 }}>
                Need a new player? <a href="/players" target="_blank">Open Players</a> to create one — they'll show up here.
              </p>
            </div>
          </>
        )}

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 18 }}>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={save}>Save squad</button>
        </div>
      </div>
    </div>
  );
}
