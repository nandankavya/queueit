import PasswordField from '../components/PasswordField.jsx';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Ticket } from 'lucide-react';
import Shell from '../components/Shell.jsx';
import { TicketStackIllustration } from '../components/Illustrations.jsx';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useToast } from '../ToastContext.jsx';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { state } = useLocation();
  const destination = /^\/(venues|track)\//.test(state?.from) ? state.from : '/';

  const submit = async (ev) => {
    ev.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.login({ email: email.trim(), password });
      login(res.token, res.user);
      showToast(`Welcome back, ${res.user.name.split(' ')[0]}!`, 'success');
      if (res.user.role === 'vendor' || res.user.role === 'staff') navigate('/vendor');
      else if (res.user.role === 'admin') navigate('/admin');
      else navigate(destination);
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Shell>
      <div className="page" style={{ maxWidth: 920, padding: '40px 24px 96px' }}>
        <div className="auth-shell">
          <div className="auth-side">
            <div className="auth-side-content">
              <div className="illustration-wrap" style={{ justifyContent: 'flex-start' }}>
                <TicketStackIllustration size={150} />
              </div>
              <h2>Your place in line,<br/>wherever you are.</h2>
              <p>Check your place, book a visit or manage your venue.</p>
            </div>
          </div>

          <div className="auth-form-panel">
            <p className="eyebrow"><Ticket size={12} /> Welcome back</p>
            <h1 style={{ fontSize: 24, marginBottom: 18 }}>Log in</h1>

            {error && <div className="error-box">{error}</div>}
            <form onSubmit={submit}>
              <div className="field">
                <label htmlFor="email">Email</label>
                <input id="email" autoComplete="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoFocus />
              </div>
              <div className="field">
                <label htmlFor="password">Password</label>
                <PasswordField id="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
              </div>
              <button className="btn primary block" disabled={submitting} style={{ marginTop: 6 }}>
                {submitting ? 'Logging in…' : 'Log in'}
              </button>
            </form>

            <p className="muted" style={{ textAlign: 'center', marginTop: 16 }}>
              New here? <Link state={state} to="/register" style={{ color: 'var(--accent-ink)', fontWeight: 600 }}>Create an account</Link>
            </p>
          </div>
        </div>
      </div>
    </Shell>
  );
}
