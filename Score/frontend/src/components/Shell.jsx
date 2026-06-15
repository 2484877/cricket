import { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/**
 * App shell with a collapsible sidebar (YouTube-style):
 *   - Expanded (default): 240px wide, full labels + icons
 *   - Collapsed: 64px rail with just icons, hover to see active state
 *
 * The collapsed state persists in localStorage so the user's preference
 * carries across reloads.
 */
export default function Shell() {
  const { admin, logout } = useAuth();
  const nav = useNavigate();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sc_sidebar_collapsed') === '1');

  useEffect(() => {
    localStorage.setItem('sc_sidebar_collapsed', collapsed ? '1' : '0');
  }, [collapsed]);

  const onLogout = () => { logout(); nav('/login'); };

  return (
    <div className={`app-layout ${collapsed ? 'collapsed' : ''}`}>
      <aside className="sidebar">
        <div className="sidebar-header">
          <button className="sidebar-toggle"
                  onClick={() => setCollapsed((c) => !c)}
                  title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                  aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>☰</button>
          <div className="brand"><span className="brand-dot" />Scorer</div>
        </div>

        <div className="group-title">Live</div>
        <NavLink to="/" end title="Matches">
          <span className="nav-icon">🏏</span><span className="nav-label">Matches</span>
        </NavLink>

        <div className="group-title">Catalog</div>
        <NavLink to="/players" title="Players">
          <span className="nav-icon">👤</span><span className="nav-label">Players</span>
        </NavLink>
        <NavLink to="/teams" title="Teams">
          <span className="nav-icon">🏟</span><span className="nav-label">Teams</span>
        </NavLink>
        <NavLink to="/tournaments" title="Tournaments">
          <span className="nav-icon">🏆</span><span className="nav-label">Tournaments</span>
        </NavLink>

        <div className="footer">
          {!collapsed && admin && (
            <div className="footer-text">
              Signed in as <strong style={{ color: '#fff' }}>{admin.username}</strong>
            </div>
          )}
          <div style={{ marginTop: 12 }}>
            <button className="btn btn-ghost btn-sm" onClick={onLogout}
                    style={{ width: '100%' }}
                    title="Sign out">
              {collapsed ? '⏻' : 'Sign out'}
            </button>
          </div>
        </div>
      </aside>
      <main className="main fade-in"><Outlet /></main>
    </div>
  );
}
