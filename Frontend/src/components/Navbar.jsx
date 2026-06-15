import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, isAdmin, logout } = useAuth();
  const nav = useNavigate();

  const onLogout = async () => {
    await logout();
    nav('/login');
  };

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to={user ? '/matches' : '/'} className="brand">
          <span className="brand-dot" />
          Striker
        </Link>

        {user && (
          <nav className="nav-links">
            <NavLink to="/matches" className={({ isActive }) => (isActive ? 'active' : '')}>
              Matches
            </NavLink>
            <NavLink to="/contests" className={({ isActive }) => (isActive ? 'active' : '')}>
              My Contests
            </NavLink>
            <NavLink to="/wallet" className={({ isActive }) => (isActive ? 'active' : '')}>
              Wallet
            </NavLink>
            {isAdmin && (
              <NavLink to="/admin" className={({ isActive }) => (isActive ? 'active' : '')}>
                Admin
              </NavLink>
            )}
          </nav>
        )}

        <div className="nav-right">
          {user ? (
            <>
              {user.wallet && (
                <Link to="/wallet" className="wallet-pill" title="Open wallet">
                  <span className="real">
                    <small>₹</small>
                    {Number(user.wallet.realMoney || 0).toFixed(2)}
                  </span>
                  <span className="coins">
                    <small>R</small>
                    {user.wallet.gameCoins || 0}
                  </span>
                </Link>
              )}
              <Link to="/account" className="btn btn-ghost btn-sm">
                {user.username}
              </Link>
              <button className="btn btn-ghost btn-sm" onClick={onLogout}>Log out</button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost btn-sm">Log in</Link>
              <Link to="/signup" className="btn btn-primary btn-sm">Sign up</Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
