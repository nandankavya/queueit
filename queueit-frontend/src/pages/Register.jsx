import PasswordField from '../components/PasswordField.jsx';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Ticket, Store, Zap, Radio, BarChart3 } from 'lucide-react';
import Shell from '../components/Shell.jsx';
import { TicketStackIllustration } from '../components/Illustrations.jsx';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useToast } from '../ToastContext.jsx';

const PHONE_REGEX = /^[6-9]\d{9}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function Register() {
  const [role, setRole] = useState('user');
  const [form, setForm] = useState({ name: '', phone: '', email: '', city: '', password: '' });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { state } = useLocation();
  const destination = /^\/(venues|track)\//.test(state?.from) ? state.from : '/';

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const validate = () => {
    const e = {};
    if (!form.name || form.name.trim().length < 2) e.name = 'Please enter your name';
    if (!EMAIL_REGEX.test(form.email.trim())) e.email = 'Enter a valid email — you\'ll use this to log in';
    if (!PHONE_REGEX.test(form.phone.trim())) e.phone = '10-digit number, starting 6–9';
    if (!form.password || form.password.length < 6) e.password = 'At least 6 characters';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async (ev) => {
    ev.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      const res = await api.register({ ...form, role });
      login(res.token, res.user);
      showToast(`Welcome to QueueIt, ${res.user.name.split(' ')[0]}!`, 'success');
      navigate(role === 'vendor' ? '/vendor' : destination);
    } catch (err) {
      setErrors({ form: err.message });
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
              <h2>More time for your day.</h2>
              <p>Join queues remotely, track your position live, and get an email the moment it's your turn.</p>
              <div className="auth-side-features">
                <div className="auth-side-feature"><Zap size={15} /> Instant tokens, no app install</div>
                <div className="auth-side-feature"><Radio size={15} /> Live position updates, pushed in real time</div>
                <div className="auth-side-feature"><BarChart3 size={15} /> Track wait times across your business</div>
              </div>
            </div>
          </div>

          <div className="auth-form-panel">
            <p className="eyebrow">Get started</p>
            <h1 style={{ fontSize: 24, marginBottom: 4 }}>Create your account</h1>
            <p className="muted" style={{ marginBottom: 18 }}>Choose how you’ll use QueueIt.</p>

            <div className="role-toggle">
              <button type="button" className={role === 'user' ? 'active' : ''} onClick={() => setRole('user')}>
                <Ticket size={14} style={{ marginRight: 6, verticalAlign: -2 }} /> Customer
              </button>
              <button type="button" className={role === 'vendor' ? 'active' : ''} onClick={() => setRole('vendor')}>
                <Store size={14} style={{ marginRight: 6, verticalAlign: -2 }} /> Business
              </button>
            </div>

            {errors.form && <div className="error-box">{errors.form}</div>}
            <form onSubmit={submit}>
              <div className="field">
                <label htmlFor="name">Full name</label>
                <input id="name" autoComplete="name" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Aditi Sharma" />
                {errors.name && <p className="field-error">{errors.name}</p>}
              </div>
              <div className="field">
                <label htmlFor="email">Email</label>
                <input id="email" autoComplete="email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} placeholder="you@example.com" />
                {errors.email && <p className="field-error">{errors.email}</p>}
              </div>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="phone">Phone number</label>
                  <input id="phone" autoComplete="tel" inputMode="numeric" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="9876543210" maxLength={10} />
                  {errors.phone && <p className="field-error">{errors.phone}</p>}
                </div>
                <div className="field">
                  <label htmlFor="city">City <span className="subtle">(optional)</span></label>
                  <input id="city" autoComplete="address-level2" value={form.city} onChange={(e) => set('city', e.target.value)} placeholder="Jammu" />
                </div>
              </div>
              <div className="field">
                <label htmlFor="password">Password</label>
                <PasswordField id="password" autoComplete="new-password" value={form.password} onChange={(e) => set('password', e.target.value)} placeholder="••••••••" />
                {errors.password && <p className="field-error">{errors.password}</p>}
              </div>
              <button className="btn primary block" disabled={submitting} style={{ marginTop: 6 }}>
                {submitting ? 'Creating account…' : role === 'vendor' ? 'Register my business' : 'Create account'}
              </button>
            </form>

            <p className="muted" style={{ textAlign: 'center', marginTop: 16 }}>
              Already have an account? <Link state={state} to="/login" style={{ color: 'var(--accent-ink)', fontWeight: 600 }}>Log in</Link>
            </p>
          </div>
        </div>
      </div>
    </Shell>
  );
}
