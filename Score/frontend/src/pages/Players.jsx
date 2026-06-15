import { useEffect, useState } from 'react';
import { Spinner, Empty, Modal } from '../components/UI';
import { playerApi } from '../api/endpoints';
import { useToast } from '../context/ToastContext';

const ROLES = ['BATSMAN', 'BOWLER', 'ALL_ROUNDER', 'WICKET_KEEPER'];
const BAT_STYLES  = ['', 'RIGHT_HAND', 'LEFT_HAND'];
const BOWL_STYLES = ['', 'RIGHT_FAST', 'LEFT_FAST', 'RIGHT_MEDIUM', 'LEFT_MEDIUM',
                     'RIGHT_OFF_SPIN', 'LEFT_ORTHODOX', 'RIGHT_LEG_SPIN', 'LEFT_CHINAMAN', 'NONE'];

const empty = { name: '', role: 'BATSMAN', photoUrl: '', battingStyle: '', bowlingStyle: 'NONE' };

/**
 * Global player catalog. Players exist independent of teams — a player can
 * be added to multiple squads. We don't capture team or nationality here.
 */
export default function Players() {
  const toast = useToast();
  const [players, setPlayers] = useState(null);
  const [search, setSearch]   = useState('');
  const [modal, setModal]     = useState(null);    // 'new' | { id, ...player }
  const [form, setForm]       = useState(empty);

  // Debounced server-side search via ?q=...
  useEffect(() => {
    const h = setTimeout(() => {
      playerApi.list(search || null).then(setPlayers).catch(() => setPlayers([]));
    }, 200);
    return () => clearTimeout(h);
  }, [search]);

  const openNew = () => { setForm(empty); setModal('new'); };
  const openEdit = (p) => {
    setForm({
      name: p.name || '',
      role: p.role || 'BATSMAN',
      photoUrl: p.photoUrl || '',
      battingStyle: p.battingStyle || '',
      bowlingStyle: p.bowlingStyle || 'NONE',
    });
    setModal({ id: p.id });
  };

  const save = async () => {
    if (!form.name.trim()) return toast.error('Name required');
    try {
      const body = {
        name: form.name.trim(),
        role: form.role,
        photoUrl: form.photoUrl || null,
        battingStyle: form.battingStyle || null,
        bowlingStyle: form.bowlingStyle || null,
      };
      if (modal === 'new') await playerApi.create(body);
      else                 await playerApi.update(modal.id, body);
      toast.success('Saved');
      setModal(null);
      // Re-fetch with current search to refresh the list
      playerApi.list(search || null).then(setPlayers);
    } catch (e) { toast.error(e.message); }
  };

  const del = async (p) => {
    if (!confirm(`Delete ${p.name}? Existing match scorecards are unaffected.`)) return;
    try {
      await playerApi.delete(p.id);
      toast.success('Deleted');
      playerApi.list(search || null).then(setPlayers);
    } catch (e) { toast.error(e.message); }
  };

  return (
    <>
      <div className="page-header">
        <div>
          <span className="eyebrow">Catalog</span>
          <h1 style={{ marginTop: 6 }}>Players</h1>
          <p style={{ color: 'var(--text-2)', fontSize: '0.88rem', marginTop: 4 }}>
            All players are listed here. Add them to team squads from the Teams page.
          </p>
        </div>
        <button className="btn btn-primary" onClick={openNew}>+ New player</button>
      </div>

      <div className="card">
        <div style={{ marginBottom: 14 }}>
          <input
            type="text"
            placeholder="Search by name…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ maxWidth: 320 }}
          />
        </div>

        {!players && <Spinner />}
        {players && players.length === 0 && (
          <Empty title={search ? 'No matches' : 'No players yet'}
                 hint={search ? 'Try a different name.' : 'Add players, then add them to team squads.'} />
        )}
        {players && players.length > 0 && (
          <table>
            <thead>
              <tr>
                <th></th>
                <th>Name</th>
                <th>Role</th>
                <th>Batting</th>
                <th>Bowling</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {players.map((p) => (
                <tr key={p.id} className="row-hover">
                  <td><Avatar url={p.photoUrl} name={p.name} /></td>
                  <td><strong>{p.name}</strong></td>
                  <td><span className="badge completed">{p.role}</span></td>
                  <td style={{ color: 'var(--text-2)' }}>{p.battingStyle?.replace('_', ' ') || '—'}</td>
                  <td style={{ color: 'var(--text-2)' }}>{p.bowlingStyle?.replace('_', ' ') || '—'}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button className="btn btn-ghost btn-sm" onClick={() => openEdit(p)}>Edit</button>{' '}
                    <button className="btn btn-ghost btn-sm" onClick={() => del(p)} style={{ color: 'var(--hot)' }}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal open={!!modal} onClose={() => setModal(null)}>
        <h3>{modal === 'new' ? 'New player' : 'Edit player'}</h3>
        <p style={{ color: 'var(--text-2)', fontSize: '0.85rem', marginTop: 4, marginBottom: 14 }}>
          Only name and role are required. A default avatar is used if no photo URL is provided.
        </p>

        <div className="form-row">
          <label>Name</label>
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus required />
        </div>

        <div className="form-row">
          <label>Role</label>
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            {ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
        </div>

        <div className="form-row">
          <label>Photo URL <span style={{ color: 'var(--text-3)', fontWeight: 400 }}>(optional)</span></label>
          <input value={form.photoUrl} onChange={(e) => setForm({ ...form, photoUrl: e.target.value })}
                 placeholder="https://…" />
        </div>

        <div className="form-grid">
          <div className="form-row">
            <label>Batting style</label>
            <select value={form.battingStyle} onChange={(e) => setForm({ ...form, battingStyle: e.target.value })}>
              {BAT_STYLES.map((s) => <option key={s} value={s}>{s || '— none —'}</option>)}
            </select>
          </div>
          <div className="form-row">
            <label>Bowling style</label>
            <select value={form.bowlingStyle} onChange={(e) => setForm({ ...form, bowlingStyle: e.target.value })}>
              {BOWL_STYLES.map((s) => <option key={s} value={s}>{s || '— none —'}</option>)}
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" onClick={() => setModal(null)}>Cancel</button>
          <button className="btn btn-primary" onClick={save}>Save</button>
        </div>
      </Modal>
    </>
  );
}

/**
 * Round avatar — uses photo if provided, otherwise initials over a colored
 * background derived from the name so each player gets a consistent default.
 */
export function Avatar({ url, name, size = 32 }) {
  if (url) {
    return (
      <img src={url} alt={name}
           style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover',
                    border: '1px solid var(--border)' }} />
    );
  }
  const initials = (name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('');
  // Stable hue from name characters
  const hue = (name || '').split('').reduce((s, c) => s + c.charCodeAt(0), 0) % 360;
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%',
      background: `hsl(${hue}, 65%, 55%)`,
      color: 'white', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      fontWeight: 700, fontSize: size * 0.4, letterSpacing: '-0.02em',
    }}>{initials}</div>
  );
}
