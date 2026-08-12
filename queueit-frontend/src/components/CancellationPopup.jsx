import { useState, useEffect } from 'react';
import { UserPlus, ArrowUpCircle, ArrowLeftRight, EyeOff, X, AlertCircle, ChevronDown } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from '../ToastContext.jsx';

const OPTIONS = [
  { key: 'add_someone', icon: UserPlus, title: 'Add someone', desc: 'Manually add a new customer into this slot' },
  { key: 'shift_someone', icon: ArrowLeftRight, title: 'Shift someone into this slot', desc: 'Move a later-waiting customer up' },
  { key: 'shift_everyone', icon: ArrowUpCircle, title: 'Shift everyone earlier', desc: 'Move all later slots one step earlier' },
  { key: 'leave_open', icon: EyeOff, title: 'Leave it open', desc: "Don't fill this slot right now" }
];

function timeLabel(d) {
  return new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function ResolveModal({ slot, onClose, onResolved }) {
  const { showToast } = useToast();
  const [action, setAction] = useState(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [candidates, setCandidates] = useState([]);
  const [tokenId, setTokenId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const queueId = typeof slot.queueId === 'object' ? slot.queueId._id : slot.queueId;
  const queueName = typeof slot.queueId === 'object' ? slot.queueId.name : 'this queue';

  useEffect(() => {
    if (action === 'shift_someone') {
      api.getShiftCandidates(queueId, slot._id).then((res) => setCandidates(res.candidates || [])).catch(() => {});
    }
  }, [action, queueId, slot._id]);

  const submit = async () => {
    if (!action) return;
    setError('');
    setSubmitting(true);
    try {
      const payload = { action };
      if (action === 'add_someone') Object.assign(payload, { name, phone, email });
      if (action === 'shift_someone') Object.assign(payload, { tokenId });
      await api.resolveSlot(slot._id, payload);
      showToast('Handled — the queue has been updated', 'success');
      onResolved();
    } catch (err) {
      setError(err.message || 'Something went wrong');
    } finally {
      setSubmitting(false);
    }
  };

  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const canSubmit =
    (action === 'add_someone' && name.trim().length >= 2 && /^[6-9]\d{9}$/.test(phone.trim()) && EMAIL_REGEX.test(email.trim())) ||
    (action === 'shift_someone' && tokenId) ||
    action === 'shift_everyone' ||
    action === 'leave_open';

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-icon"><AlertCircle size={20} /></div>
        <p className="modal-title">{slot.pendingAction?.cancelledUserName || 'A customer'} cancelled their {timeLabel(slot.slotTime)} slot</p>
        <p className="modal-message">{queueName} — what would you like to do with this opening?</p>

        <div style={{ marginTop: 16 }}>
          {OPTIONS.map((opt) => {
            const Icon = opt.icon;
            return (
              <div
                key={opt.key}
                className={`action-option ${action === opt.key ? 'selected' : ''}`}
                onClick={() => setAction(opt.key)}
              >
                <div className="action-option-icon"><Icon size={16} /></div>
                <div>
                  <p className="action-option-title">{opt.title}</p>
                  <p className="action-option-desc">{opt.desc}</p>
                </div>
              </div>
            );
          })}
        </div>

        {action === 'add_someone' && (
          <div style={{ marginTop: 4 }}>
            <div className="field"><label>Customer name</label><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" /></div>
            <div className="field-row">
              <div className="field"><label>Phone number</label><input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10-digit number" maxLength={10} /></div>
              <div className="field"><label>Email</label><input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="customer@email.com" /></div>
            </div>
          </div>
        )}

        {action === 'shift_someone' && (
          <div className="field">
            <label>Who should move up?</label>
            <select value={tokenId} onChange={(e) => setTokenId(e.target.value)}>
              <option value="">Select a waiting customer…</option>
              {candidates.map((c) => (
                <option key={c._id} value={c._id}>
                  #{c.tokenNumber} — {c.userId?.name || 'Customer'} {c.scheduledFor ? `(booked ${timeLabel(c.scheduledFor)})` : '(walk-in)'}
                </option>
              ))}
            </select>
            {candidates.length === 0 && <p className="field-hint">No one else is currently waiting.</p>}
          </div>
        )}

        {error && <div className="error-box" style={{ marginTop: 10 }}>{error}</div>}

        <div className="btn-row" style={{ marginTop: 16 }}>
          <button className="btn ghost block" onClick={onClose}>Cancel</button>
          <button className="btn primary block" disabled={!canSubmit || submitting} onClick={submit}>
            {submitting ? 'Applying…' : 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function CancellationPopup({ pendingActions, onResolved }) {
  const [minimized, setMinimized] = useState(false);
  const [resolving, setResolving] = useState(null);

  if (!pendingActions || pendingActions.length === 0) return null;

  if (minimized) {
    return (
      <button className="pending-badge-btn" onClick={() => setMinimized(false)}>
        <AlertCircle size={16} />
        Pending cancellations
        <span className="count">{pendingActions.length}</span>
      </button>
    );
  }

  return (
    <>
      {pendingActions.map((slot) => {
        const queueName = typeof slot.queueId === 'object' ? slot.queueId.name : 'Queue';
        return (
          <div className="pending-banner" key={slot._id}>
            <div className="pending-banner-head">
              <AlertCircle size={17} color="var(--accent-ink)" />
              <span className="pending-banner-title">
                {slot.pendingAction?.cancelledUserName || 'A customer'} cancelled their {timeLabel(slot.slotTime)} slot in {queueName}
              </span>
              <button
                className="btn ghost sm"
                style={{ marginLeft: 'auto', padding: '4px 8px' }}
                onClick={() => setMinimized(true)}
                title="Minimize"
              >
                <ChevronDown size={14} />
              </button>
            </div>
            <div className="btn-row" style={{ marginTop: 10 }}>
              <button className="btn primary sm" onClick={() => setResolving(slot)}>Decide what to do</button>
            </div>
          </div>
        );
      })}

      {resolving && (
        <ResolveModal
          slot={resolving}
          onClose={() => setResolving(null)}
          onResolved={() => { setResolving(null); onResolved(); }}
        />
      )}
    </>
  );
}
