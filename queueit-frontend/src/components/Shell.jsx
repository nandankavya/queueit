import { useNavigate } from 'react-router-dom';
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
          <div className="brand" onClick={() => navigate('/')} style={{ cursor: 'pointer' }}>
            <span className="brand-mark">Q</span>
            Queue<span className="accent">It</span>
            <span className="tag">beta</span>
          </div>

          <div className="nav-links">
            <a onClick={() => navigate('/')} className="navlink">Browse</a>

            {!user && (
              <>
                <a onClick={() => navigate('/register')} className="navlink">Sign up</a>
                <span className="nav-divider" />
                <button className="btn sm primary" onClick={() => navigate('/login')}>Log in</button>
              </>
            )}

            {user && (user.role === 'vendor' || user.role === 'staff') && (
              <a onClick={() => navigate('/vendor')} className="navlink">
                <LayoutDashboard size={15} /> Dashboard
              </a>
            )}
            {user && user.role === 'admin' && (
              <a onClick={() => navigate('/admin')} className="navlink">
                <ShieldCheck size={15} /> Admin panel
              </a>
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
