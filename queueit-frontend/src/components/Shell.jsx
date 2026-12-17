import { Link, useNavigate } from 'react-router-dom';
import { Ticket, LogOut, LayoutDashboard, ShieldCheck } from 'lucide-react';
import { useAuth } from '../AuthContext.jsx';

export default function Shell({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <>
      <div className="bg-layer" />
      <nav className="topnav">
        <div className="topnav-inner">
          <Link className="brand" to="/">
            <span className="brand-mark"><Ticket size={20}/></span>
            <span>Queue<span className="accent">It</span></span>
            <span className="tag">beta</span>
          </Link>

          <div className="nav-links">
            <Link to="/" className="navlink">Browse</Link>

            {!user && (
              <>
                <Link to="/register" className="navlink">Sign up</Link>
                <span className="nav-divider" />
                <button className="btn sm primary" onClick={() => navigate('/login')}>Log in</button>
              </>
            )}

            {user && (user.role === 'vendor' || user.role === 'staff') && (
              <Link to="/vendor" className="navlink">
                <LayoutDashboard size={15} /> Dashboard
              </Link>
            )}
            {user && user.role === 'admin' && (
              <Link to="/admin" className="navlink">
                <ShieldCheck size={15} /> Admin panel
              </Link>
            )}

            {user && (
              <>
                <span className="nav-divider" />
                <span className="navlink" style={{ cursor: 'default', color: 'var(--ink)' }}>
                  <Ticket size={15} /> {user.name?.split(' ')[0]}
                </span>
                <button className="btn ghost sm" onClick={handleLogout}>
                  <LogOut size={14} /> Log out
                </button>
              </>
            )}
          </div>
        </div>
      </nav>
      {children}
    </>
  );
}
