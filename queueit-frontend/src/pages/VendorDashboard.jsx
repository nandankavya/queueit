import { useEffect, useState, useCallback } from 'react';
import {
  LayoutGrid, ListChecks, Settings as SettingsIcon, Plus, Play, Pause,
  UserPlus, SkipForward, CheckCircle2, Users, Store, Clock, Coffee, AlertTriangle,
  MapPin, Navigation, UsersRound, Trash2, ShieldCheck
} from 'lucide-react';
import Shell from '../components/Shell.jsx';
import CancellationPopup from '../components/CancellationPopup.jsx';
import QueueVisualizer from '../components/QueueVisualizer.jsx';
import { FilterBar, SearchField, DataTable, StatusBadge } from '../components/DataTable.jsx';
import { CardSkeleton } from '../components/Skeleton.jsx';
import { EmptyQueueIllustration } from '../components/Illustrations.jsx';
import { api } from '../api.js';
import { useAuth } from '../AuthContext.jsx';
import { useToast } from '../ToastContext.jsx';
import { useSocketRoom } from '../socket.js';

const DAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const DAY_LABELS = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };

// ---------- Venue registration ----------

function VenueSetupForm({ onCreated }) {
  const { showToast } = useToast();
  const [form, setForm] = useState({ name: '', category: '', description: '', address: '', contactPerson: '', phone: '', email: '' });
  const [location, setLocation] = useState(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const captureLocation = () => {
    if (!navigator.geolocation) return showToast('Geolocation not supported by this browser', 'error');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setLocating(false); showToast('Location captured', 'success'); },
      () => { setLocating(false); showToast('Could not get your location — you can add it later in Settings', 'error'); },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const submit = async (ev) => {
    ev.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.registerVenue({ ...form, location });
      showToast('Venue registered!', 'success');
      onCreated(res.venue);
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page" style={{ maxWidth: 560 }}>
      <div className="page-header">
        <p className="eyebrow"><Store size={13} /> Merchant setup</p>
        <h1 style={{ fontSize: 26 }}>Register your business</h1>
        <p className="muted">Set this up once — you can edit hours and details anytime.</p>
      </div>
      <div className="card" style={{ paddingLeft: 20 }}>
        {error && <div className="error-box">{error}</div>}
        <form onSubmit={submit}>
          <div className="field-row">
            <div className="field"><label>Business name</label><input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Sharma Hair Studio" /></div>
            <div className="field"><label>Category</label><input value={form.category} onChange={(e) => set('category', e.target.value)} placeholder="Barber, Clinic, Gym…" /></div>
          </div>
          <div className="field"><label>Address</label><input value={form.address} onChange={(e) => set('address', e.target.value)} placeholder="Shop 12, Main Market" /></div>

          <div className="field">
            <label>Location <span className="subtle">(so customers can see how far away you are)</span></label>
            <div className="btn-row">
              <button type="button" className="btn ghost sm" onClick={captureLocation} disabled={locating}>
                <Navigation size={13} /> {locating ? 'Locating…' : 'Use my current location'}
              </button>
              {location && <span className="loc-badge"><MapPin size={11} />{location.lat.toFixed(4)}, {location.lng.toFixed(4)}</span>}
            </div>
          </div>

          <div className="field"><label>Description <span className="subtle">(optional)</span></label><textarea rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="What makes your place special?" /></div>
          <div className="field-row">
            <div className="field"><label>Contact person</label><input value={form.contactPerson} onChange={(e) => set('contactPerson', e.target.value)} /></div>
            <div className="field"><label>Phone</label><input value={form.phone} onChange={(e) => set('phone', e.target.value)} maxLength={10} /></div>
          </div>
          <div className="field"><label>Business email <span className="subtle">(optional — separate from your login email)</span></label><input value={form.email} onChange={(e) => set('email', e.target.value)} /></div>
          <button className="btn primary block" disabled={submitting} style={{ marginTop: 6 }}>
            {submitting ? 'Registering…' : 'Register venue'}
          </button>
        </form>
      </div>
    </div>
  );
}

// ---------- Queue creation ----------

function CreateQueueForm({ onCreated }) {
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', counters: 1, averageServiceTime: 600, maxPerDay: 100 });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (ev) => {
    ev.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await api.createQueue(form);
      showToast(`Queue "${res.queue.name}" created`, 'success');
      setForm({ name: '', counters: 1, averageServiceTime: 600, maxPerDay: 100 });
      setOpen(false);
      onCreated();
    } catch (err) {
      setError(err.message || 'Failed to create queue');
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) {
    return <button className="btn primary" onClick={() => setOpen(true)}><Plus size={15} /> New queue / service</button>;
  }

  return (
    <div className="card" style={{ paddingLeft: 20 }}>
      <p className="card-title">New queue / service</p>
      {error && <div className="error-box">{error}</div>}
      <form onSubmit={submit}>
        <div className="field"><label>Name</label><input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Haircut, General consultation…" /></div>
        <div className="field-row">
          <div className="field"><label>Avg. service time (seconds)</label><input type="number" value={form.averageServiceTime} onChange={(e) => set('averageServiceTime', e.target.value)} /></div>
          <div className="field"><label>Counters</label><input type="number" value={form.counters} onChange={(e) => set('counters', e.target.value)} /></div>
        </div>
        <div className="field"><label>Max per day</label><input type="number" value={form.maxPerDay} onChange={(e) => set('maxPerDay', e.target.value)} /></div>
        <div className="btn-row">
          <button className="btn ghost" type="button" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn primary" disabled={submitting}>{submitting ? 'Creating…' : 'Create queue'}</button>
        </div>
      </form>
    </div>
  );
}

// ---------- One live queue panel (used by both owner and scoped staff) ----------

function QueuePanel({ queue, onChanged }) {
  const { showToast } = useToast();
  const [tokens, setTokens] = useState([]);
  const [venueState, setVenueState] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [addingWalkIn, setAddingWalkIn] = useState(false);
  const [walkIn, setWalkIn] = useState({ name: '', phone: '', email: '' });

  const refresh = useCallback(() => {
    api.getQueueTokens(queue._id).then((res) => {
      setTokens(res.tokens || []);
      setVenueState(res.venue || {});
    }).finally(() => setLoading(false));
  }, [queue._id]);

  useEffect(() => { refresh(); }, [refresh]);
  useSocketRoom(`queue:${queue._id}`, 'queue-update', refresh);

  const act = async (fn, successMsg) => {
    setBusy(true);
    try {
      await fn();
      showToast(successMsg, 'success');
      refresh();
      onChanged();
    } catch (err) {
      showToast(err.message || 'Action failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const submitWalkIn = async (ev) => {
    ev.preventDefault();
    setBusy(true);
    try {
      const res = await api.addWalkIn(queue._id, walkIn);
      showToast(res.message, 'success');
      setWalkIn({ name: '', phone: '', email: '' });
      setAddingWalkIn(false);
      refresh();
    } catch (err) {
      showToast(err.message || 'Could not add walk-in', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" style={{ paddingLeft: 20 }}>
      <div className="card-row">
        <div>
          <p className="card-title">{queue.name}</p>
          <div className="btn-row" style={{ marginTop: 4 }}>
            <span className="badge neutral"><Users size={12} />{tokens.length} waiting</span>
            {queue.nowServing != null && <span className="badge">Now serving #{queue.nowServing}</span>}
            {!queue.isActive && <span className="badge paused">Paused</span>}
            {venueState.pausedToday && <span className="badge paused"><Coffee size={11} /> Venue on break</span>}
          </div>
        </div>
        <div className="btn-row">
          <button className="btn sm ghost" disabled={busy} onClick={() => act(() => api.togglePauseQueue(queue._id), queue.isActive ? 'Queue paused' : 'Queue resumed')}>
            {queue.isActive ? <><Pause size={13} /> Pause</> : <><Play size={13} /> Resume</>}
          </button>
        </div>
      </div>

      <hr className="dashed-divider" />

      {loading ? (
        <div className="skeleton-line" style={{ height: 40 }} />
      ) : tokens.length === 0 ? (
        <div className="center-note" style={{ padding: '14px 0' }}>
          <div className="illustration-wrap"><EmptyQueueIllustration size={80} /></div>
          No one waiting right now.
        </div>
      ) : (
        <>
          <QueueVisualizer count={tokens.length} />
          <div style={{ marginTop: 10 }}>
            {tokens.map((t, i) => (
              <div className="token-row" key={t._id}>
                <span><span className="token-badge">#{t.tokenNumber}</span> {t.userId?.name || 'Customer'}</span>
                <span className="muted">{t.scheduledFor ? 'Booked' : 'Walk-in'} {i === 0 && <strong style={{ color: 'var(--teal)' }}>· up next</strong>}</span>
              </div>
            ))}
          </div>
        </>
      )}

      <div className="btn-row" style={{ marginTop: 14 }}>
        <button className="btn teal sm" disabled={busy || tokens.length === 0} onClick={() => act(() => api.serveNext(queue._id), 'Served — moving to next')}>
          <CheckCircle2 size={13} /> Serve next
        </button>
        <button className="btn subtle sm" disabled={busy || tokens.length === 0} onClick={() => act(() => api.skipCurrent(queue._id), 'Marked as no-show')}>
          <SkipForward size={13} /> Skip
        </button>
        <button className="btn ghost sm" onClick={() => setAddingWalkIn((v) => !v)}>
          <UserPlus size={13} /> Add walk-in
        </button>
      </div>

      {addingWalkIn && (
        <form onSubmit={submitWalkIn} style={{ marginTop: 12 }}>
          <div className="field-row">
            <div className="field"><label>Name</label><input value={walkIn.name} onChange={(e) => setWalkIn((w) => ({ ...w, name: e.target.value }))} /></div>
            <div className="field"><label>Phone</label><input value={walkIn.phone} onChange={(e) => setWalkIn((w) => ({ ...w, phone: e.target.value }))} maxLength={10} /></div>
          </div>
          <div className="field"><label>Email <span className="subtle">(required — for queue updates)</span></label><input value={walkIn.email} onChange={(e) => setWalkIn((w) => ({ ...w, email: e.target.value }))} /></div>
          <button className="btn primary sm" disabled={busy}>Add to queue</button>
        </form>
      )}
    </div>
  );
}

// ---------- Overview tab (owner) ----------

function OverviewTab({ venue, refreshVenue }) {
  const [pendingActions, setPendingActions] = useState([]);

  const loadPending = useCallback(() => {
    api.getAllPendingActions().then((res) => setPendingActions(res.pendingActions || []));
  }, []);

  useEffect(() => { loadPending(); }, [loadPending]);
  useSocketRoom(`venue:${venue._id}`, 'slot-cancelled', loadPending);
  useSocketRoom(`venue:${venue._id}`, 'pending-actions-update', loadPending);

  return (
    <div>
      {venue.approvalStatus === 'pending' && (
        <div className="info-box"><AlertTriangle size={14} style={{ verticalAlign: -2, marginRight: 6 }} />Your venue is awaiting admin approval — queues won't be visible to customers yet.</div>
      )}
      {venue.approvalStatus === 'rejected' && (
        <div className="error-box"><AlertTriangle size={14} style={{ verticalAlign: -2, marginRight: 6 }} />Your venue application was rejected. Update your details and contact support.</div>
      )}

      <div className="queue-summary">
        <div><small>Services</small><strong>{venue.queues?.length || 0}</strong></div>
        <div><small>Active queues</small><strong>{venue.queues?.filter(q => q.isActive).length || 0}</strong></div>
        <div><small>Venue</small><strong>{venue.pausedToday ? 'On break' : venue.approvalStatus || '—'}</strong></div>
      </div>
      <CancellationPopup pendingActions={pendingActions} onResolved={loadPending} />

      <div className="btn-row" style={{ marginBottom: 16 }}>
        <CreateQueueForm onCreated={refreshVenue} />
      </div>

      {(venue.queues || []).length === 0 ? (
        <div className="card"><div className="center-note">No queues yet — create your first one above.</div></div>
      ) : (
        venue.queues.map((q) => <QueuePanel key={q._id} queue={q} onChanged={loadPending} />)
      )}
    </div>
  );
}

// ---------- Records tab ----------

function RecordsTab() {
  const [records, setRecords] = useState([]);
  const [queues, setQueues] = useState([]);
  const [filters, setFilters] = useState({});
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    api.getVendorRecords({ ...filters, search }).then((res) => {
      setRecords(res.records || []);
      setQueues(res.queues || []);
    }).finally(() => setLoading(false));
  }, [filters, search]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const filterDefs = [
    { key: 'queueId', label: 'Queue', type: 'select', options: queues.map((q) => ({ value: q._id, label: q.name })) },
    { key: 'status', label: 'Status', type: 'select', options: ['waiting', 'served', 'skipped', 'cancelled'].map((s) => ({ value: s, label: s })) },
    { key: 'bookingType', label: 'Type', type: 'select', options: [{ value: 'walk_in', label: 'Walk-in' }, { value: 'booked', label: 'Booked' }] },
    { key: 'dateFrom', label: 'From', type: 'date' },
    { key: 'dateTo', label: 'To', type: 'date' }
  ];

  return (
    <div>
      <p className="section-title"><ListChecks size={16} /> Queue history</p>
      <FilterBar filters={filterDefs} values={filters} onChange={(k, v) => setFilters((f) => ({ ...f, [k]: v }))} />
      <div style={{ marginBottom: 14 }}><SearchField value={search} onChange={setSearch} /></div>
      {loading ? <CardSkeleton count={2} /> : (
        <DataTable
          columns={[
            { key: 'tokenNumber', label: 'Token', mono: true, render: (r) => `#${r.tokenNumber}` },
            { key: 'queue', label: 'Queue', render: (r) => r.queueId?.name },
            { key: 'customer', label: 'Customer', render: (r) => r.userId?.name },
            { key: 'email', label: 'Email', render: (r) => r.userId?.email },
            { key: 'type', label: 'Type', render: (r) => (r.scheduledFor ? 'Booked' : 'Walk-in') },
            { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            { key: 'joinedAt', label: 'Joined', render: (r) => new Date(r.joinedAt).toLocaleString() }
          ]}
          rows={records}
        />
      )}
    </div>
  );
}

// ---------- Staff tab (owner only — Week 4 scoped permissions) ----------

function StaffTab() {
  const { showToast } = useToast();
  const [staff, setStaff] = useState([]);
  const [queues, setQueues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: '', email: '', phone: '', assignedQueueIds: [] });
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    api.getStaff().then((res) => { setStaff(res.staff || []); setQueues(res.queues || []); }).finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const toggleQueue = (id) => {
    setForm((f) => ({
      ...f,
      assignedQueueIds: f.assignedQueueIds.includes(id) ? f.assignedQueueIds.filter((x) => x !== id) : [...f.assignedQueueIds, id]
    }));
  };

  const submit = async (ev) => {
    ev.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.addStaffMember(form);
      showToast(res.message, 'success');
      setForm({ name: '', email: '', phone: '', assignedQueueIds: [] });
      load();
    } catch (err) {
      showToast(err.message || 'Failed to add staff', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const remove = async (userId) => {
    try {
      await api.removeStaffMember(userId);
      showToast('Staff member removed', 'info');
      load();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div>
      <p className="section-title"><ShieldCheck size={16} /> Staff — scoped to specific queues</p>
      <p className="muted" style={{ marginBottom: 14 }}>Ask staff to register as customers first. Enter their registered email and phone, then assign their queues. This switches their account to staff.</p>

      {loading ? <CardSkeleton count={1} /> : (
        <div className="card" style={{ paddingLeft: 20, marginBottom: 18 }}>
          {staff.length === 0 ? (
            <p className="center-note" style={{ padding: '8px 0' }}>No staff added yet.</p>
          ) : staff.map((s) => (
            <div className="staff-row" key={s.userId?._id}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="staff-avatar">{s.userId?.name?.[0]?.toUpperCase() || '?'}</div>
                <div>
                  <p style={{ fontWeight: 600, fontSize: 13.5, margin: 0 }}>{s.userId?.name}</p>
                  <p className="subtle" style={{ margin: 0 }}>{s.userId?.email} · {s.assignedQueueIds.length} queue{s.assignedQueueIds.length === 1 ? '' : 's'} assigned</p>
                </div>
              </div>
              <button className="btn ghost sm" onClick={() => remove(s.userId?._id)}><Trash2 size={13} /></button>
            </div>
          ))}
        </div>
      )}

      <div className="card" style={{ paddingLeft: 20 }}>
        <p className="card-title">Add staff member</p>
        <form onSubmit={submit}>
          <div className="field-row">
            <div className="field"><label>Name</label><input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} /></div>
            <div className="field"><label>Phone</label><input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} maxLength={10} /></div>
          </div>
          <div className="field"><label>Email</label><input value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} /></div>
          <div className="field">
            <label>Assign to queues</label>
            {queues.length === 0 ? <p className="field-hint">Create a queue first.</p> : queues.map((q) => (
              <div className="queue-check-row" key={q._id}>
                <input type="checkbox" checked={form.assignedQueueIds.includes(q._id)} onChange={() => toggleQueue(q._id)} />
                {q.name}
              </div>
            ))}
          </div>
          <button className="btn primary sm" disabled={submitting}><UsersRound size={13} /> {submitting ? 'Adding…' : 'Add staff member'}</button>
        </form>
      </div>
    </div>
  );
}

// ---------- Settings tab ----------

function SettingsTab({ venue, refreshVenue }) {
  const { showToast } = useToast();
  const [hours, setHours] = useState(venue.weeklyHours || []);
  const [location, setLocation] = useState(venue.location || null);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pauseForm, setPauseForm] = useState({ label: '', returnEstimate: '' });

  const updateDay = (day, field, value) => {
    setHours((h) => h.map((d) => (d.day === day ? { ...d, [field]: value } : d)));
  };
  const addBreak = (day) => {
    setHours((h) => h.map((d) => (d.day === day ? { ...d, breaks: [...(d.breaks || []), { start: '13:00', end: '14:00', label: 'Lunch' }] } : d)));
  };
  const updateBreak = (day, idx, field, value) => {
    setHours((h) => h.map((d) => {
      if (d.day !== day) return d;
      const breaks = [...(d.breaks || [])];
      breaks[idx] = { ...breaks[idx], [field]: value };
      return { ...d, breaks };
    }));
  };
  const removeBreak = (day, idx) => {
    setHours((h) => h.map((d) => (d.day === day ? { ...d, breaks: d.breaks.filter((_, i) => i !== idx) } : d)));
  };

  const captureLocation = () => {
    if (!navigator.geolocation) return showToast('Geolocation not supported', 'error');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setLocating(false); },
      () => { setLocating(false); showToast('Could not get location', 'error'); },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const saveLocation = async () => {
    try {
      await api.updateMyVenue({ location });
      showToast('Location updated', 'success');
      refreshVenue();
    } catch (err) { showToast(err.message, 'error'); }
  };

  const saveHours = async () => {
    setSaving(true);
    try {
      await api.updateMyVenue({ weeklyHours: hours });
      showToast('Hours updated', 'success');
      refreshVenue();
    } catch (err) {
      showToast(err.message || 'Failed to save', 'error');
    } finally {
      setSaving(false);
    }
  };

  const togglePause = async (active) => {
    try {
      await api.toggleAdhocPause(active ? { active: true, ...pauseForm } : { active: false });
      showToast(active ? 'Venue paused' : 'Venue resumed', 'info');
      refreshVenue();
    } catch (err) {
      showToast(err.message || 'Failed to update', 'error');
    }
  };

  return (
    <div>
      <p className="section-title"><MapPin size={16} /> Location</p>
      <div className="card" style={{ paddingLeft: 20 }}>
        <p className="muted" style={{ marginBottom: 10 }}>Powers "near you" matching and distance estimates on the customer side.</p>
        <div className="btn-row">
          <button className="btn ghost sm" onClick={captureLocation} disabled={locating}>
            <Navigation size={13} /> {locating ? 'Locating…' : 'Update to my current location'}
          </button>
          {location?.lat != null && <span className="loc-badge"><MapPin size={11} />{location.lat.toFixed(4)}, {location.lng.toFixed(4)}</span>}
          <button className="btn primary sm" onClick={saveLocation} disabled={!location}>Save location</button>
        </div>
      </div>

      <p className="section-title" style={{ marginTop: 26 }}><Coffee size={16} /> Ad-hoc break</p>
      <div className="card" style={{ paddingLeft: 20 }}>
        {venue.pausedToday ? (
          <>
            <p className="muted">Currently on a break: <strong>{venue.pauseLabel}</strong></p>
            <button className="btn primary sm" onClick={() => togglePause(false)} style={{ marginTop: 10 }}><Play size={13} /> Resume now</button>
          </>
        ) : (
          <>
            <p className="muted" style={{ marginBottom: 10 }}>Step away for a bit without touching your weekly hours — customers see a label instead of a generic "paused" state.</p>
            <div className="field-row">
              <div className="field"><label>Label</label><input value={pauseForm.label} onChange={(e) => setPauseForm((f) => ({ ...f, label: e.target.value }))} placeholder="Back in 10 mins" /></div>
              <div className="field"><label>Return estimate</label><input type="time" onChange={(e) => {
                const [h, m] = e.target.value.split(':');
                const d = new Date(); d.setHours(h, m, 0, 0);
                setPauseForm((f) => ({ ...f, returnEstimate: d.toISOString() }));
              }} /></div>
            </div>
            <button className="btn danger sm" onClick={() => togglePause(true)}><Pause size={13} /> Pause venue</button>
          </>
        )}
      </div>

      <p className="section-title" style={{ marginTop: 26 }}><Clock size={16} /> Weekly hours & recurring breaks</p>
      {DAY_ORDER.map((day) => {
        const d = hours.find((h) => h.day === day) || { day, open: '09:00', close: '18:00', isClosed: false, breaks: [] };
        return (
          <div className="card" key={day} style={{ paddingLeft: 20 }}>
            <div className="card-row">
              <p className="card-title" style={{ marginBottom: 0 }}>{DAY_LABELS[day]}</p>
              <label className="switch">
                <input type="checkbox" checked={!d.isClosed} onChange={(e) => updateDay(day, 'isClosed', !e.target.checked)} />
                <span className="switch-track" />
              </label>
            </div>
            {!d.isClosed && (
              <>
                <div className="field-row" style={{ marginTop: 12 }}>
                  <div className="field"><label>Open</label><input type="time" value={d.open} onChange={(e) => updateDay(day, 'open', e.target.value)} /></div>
                  <div className="field"><label>Close</label><input type="time" value={d.close} onChange={(e) => updateDay(day, 'close', e.target.value)} /></div>
                </div>
                {(d.breaks || []).map((b, idx) => (
                  <div className="field-row" key={idx} style={{ alignItems: 'flex-end' }}>
                    <div className="field"><label>Break start</label><input type="time" value={b.start} onChange={(e) => updateBreak(day, idx, 'start', e.target.value)} /></div>
                    <div className="field"><label>Break end</label><input type="time" value={b.end} onChange={(e) => updateBreak(day, idx, 'end', e.target.value)} /></div>
                    <button className="btn ghost sm" style={{ marginBottom: 15 }} onClick={() => removeBreak(day, idx)}>Remove</button>
                  </div>
                ))}
                <button className="btn subtle sm" onClick={() => addBreak(day)}><Plus size={12} /> Add recurring break</button>
              </>
            )}
          </div>
        );
      })}
      <button className="btn primary" disabled={saving} onClick={saveHours}>{saving ? 'Saving…' : 'Save hours & breaks'}</button>
    </div>
  );
}

// ---------- Staff-scoped dashboard (limited view — only assigned queues) ----------

function StaffDashboard() {
  const [scope, setScope] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    api.getMyStaffScope().then(setScope).catch(() => setScope(null)).finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  if (loading) return <Shell><div className="page"><CardSkeleton count={2} /></div></Shell>;
  if (!scope) return <Shell><div className="page"><div className="center-note">You haven't been assigned to a venue yet — ask your manager to add you.</div></div></Shell>;

  return (
    <Shell>
      <div className="page">
        <div className="page-header">
          <p className="eyebrow"><ShieldCheck size={13} /> Staff access</p>
          <h1 style={{ fontSize: 24 }}>{scope.venue.name}</h1>
          <p className="muted">You can manage {scope.queues.length} assigned queue{scope.queues.length === 1 ? '' : 's'}.</p>
        </div>
        <h2 className="area-title">Assigned queues</h2>
        {scope.queues.length === 0 ? (
          <div className="card"><div className="center-note">No queues assigned to you yet.</div></div>
        ) : (
          scope.queues.map((q) => <QueuePanel key={q._id} queue={q} onChanged={() => {}} />)
        )}
      </div>
    </Shell>
  );
}

// ---------- Root ----------

export default function VendorDashboard() {
  const { user } = useAuth();
  const [venue, setVenue] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('overview');

  const refreshVenue = useCallback(() => {
    api.getMyVenue().then((res) => { setVenue(res.venue); setNotFound(false); })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { if (user?.role === 'vendor') refreshVenue(); else setLoading(false); }, [refreshVenue, user]);

  if (user?.role === 'staff') return <StaffDashboard />;

  if (loading) {
    return <Shell><div className="page"><CardSkeleton count={3} /></div></Shell>;
  }

  if (notFound || !venue) {
    return <Shell><VenueSetupForm onCreated={refreshVenue} /></Shell>;
  }

  const TABS = [
    { key: 'overview', label: 'Overview', icon: LayoutGrid },
    { key: 'records', label: 'Records', icon: ListChecks },
    { key: 'staff', label: 'Staff', icon: UsersRound },
    { key: 'settings', label: 'Settings', icon: SettingsIcon }
  ];

  return (
    <Shell>
      <div className="page-wide">
        <div className="page-header">
          <p className="eyebrow"><Store size={13} /> Merchant dashboard</p>
          <h1 style={{ fontSize: 26 }}>{venue.name}</h1>
        </div>

        <div className="dash-shell">
          <div className="tab-rail">
            {TABS.map((t) => {
              const Icon = t.icon;
              return (
                <button key={t.key} aria-pressed={tab === t.key} className={`tab-stub ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
                  <Icon size={15} /> {t.label}
                </button>
              );
            })}
          </div>

          <div className="workspace-panel">
            <h2 className="area-title">{TABS.find(t => t.key === tab)?.label}</h2>
            {tab === 'overview' && <OverviewTab venue={venue} refreshVenue={refreshVenue} />}
            {tab === 'records' && <RecordsTab />}
            {tab === 'staff' && <StaffTab />}
            {tab === 'settings' && <SettingsTab venue={venue} refreshVenue={refreshVenue} />}
          </div>
        </div>
      </div>
    </Shell>
  );
}
