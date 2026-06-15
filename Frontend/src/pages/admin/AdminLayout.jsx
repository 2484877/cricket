import { NavLink, Outlet } from 'react-router-dom';

/**
 * Admin uses a sidebar instead of the ad-gutter shell since the dashboard
 * is information-dense and an internal tool — no ad placements here.
 */
export default function AdminLayout() {
  return (
    <div
      className="admin-layout fade-in"
      style={{ maxWidth: 1320, margin: '0 auto', padding: '0 24px' }}
    >
      <aside className="admin-sidebar">
        <div className="group-title">Operations</div>
        <NavLink to="/admin" end>Overview</NavLink>
        <NavLink to="/admin/matches">Matches</NavLink>
        <NavLink to="/admin/players">Cricket players</NavLink>
        <NavLink to="/admin/contests">Contests</NavLink>

        <div className="group-title">Trust &amp; safety</div>
        <NavLink to="/admin/users">Users</NavLink>
        <NavLink to="/admin/withdrawals">Withdrawals</NavLink>
      </aside>

      <main style={{ padding: '8px 0 80px', minWidth: 0 }}>
        <Outlet />
      </main>
    </div>
  );
}
